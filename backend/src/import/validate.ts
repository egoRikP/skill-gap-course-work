import { checkTopicBank } from '../content/question-bank.js';
import type { Level, ProfileStatus } from '../generated/prisma/enums.js';
import type { ImportIssue } from './errors.js';
import type { ContentPackage, Material, Question, VacanciesPackage } from './schemas.js';

const MAX_BASE_TOPICS = 4;

export interface TopicState {
  name: string;
  skill: string;
  prerequisites: string[];
}

export interface ProfileState {
  status: ProfileStatus;
  skills: ContentPackage['profiles'][number]['skills'];
  topics: ContentPackage['profiles'][number]['topics'];
}

/** Поточний стан каталогу в БД, проіндексований за стабільними ключами. */
export interface CatalogState {
  professions: Map<string, string>;
  skills: Map<string, string>;
  topics: Map<string, TopicState>;
  profiles: Map<string, ProfileState>;
  questions: Map<string, Question>;
  materials: Map<string, Material>;
}

export function profileKey(profession: string, level: Level): string {
  return `${profession}/${level}`;
}

export function validateContent(content: ContentPackage, state: CatalogState): ImportIssue[] {
  const professions = new Set([...state.professions.keys(), ...content.professions.map((p) => p.key)]);
  const skills = new Set([...state.skills.keys(), ...content.skills.map((s) => s.key)]);
  const topics = new Set([...state.topics.keys(), ...content.topics.map((t) => t.key)]);

  const issues: ImportIssue[] = [
    ...findDuplicates(content.professions.map((p) => p.key), (i) => `professions[${i}].key`),
    ...findDuplicates(content.skills.map((s) => s.key), (i) => `skills[${i}].key`),
    ...findDuplicates(content.topics.map((t) => t.key), (i) => `topics[${i}].key`),
    ...findDuplicates(
      content.profiles.map((p) => profileKey(p.profession, p.level)),
      (i) => `profiles[${i}]`,
    ),
    ...findDuplicates(content.questions.map((q) => q.key), (i) => `questions[${i}].key`),
    ...findDuplicates(content.materials.map((m) => m.key), (i) => `materials[${i}].key`),
    ...findUnknown(
      content.questions.map((q) => q.topic),
      topics,
      'тема',
      (i) => `questions[${i}].topic`,
    ),
    ...findUnknown(
      content.materials.map((m) => m.topic),
      topics,
      'тема',
      (i) => `materials[${i}].topic`,
    ),
  ];

  content.topics.forEach((topic, i) => {
    const path = `topics[${i}]`;
    issues.push(
      ...findUnknown([topic.skill], skills, 'навичка', () => `${path}.skill`),
      ...findUnknown(topic.prerequisites, topics, 'тема', (j) => `${path}.prerequisites[${j}]`),
      ...findDuplicates(topic.prerequisites, (j) => `${path}.prerequisites[${j}]`),
    );
  });

  content.profiles.forEach((profile, i) => {
    const path = `profiles[${i}]`;
    const skillKeys = profile.skills.map((s) => s.skill);
    const topicKeys = profile.topics.map((t) => t.topic);
    issues.push(
      ...findUnknown([profile.profession], professions, 'професія', () => `${path}.profession`),
      ...findUnknown(skillKeys, skills, 'навичка', (j) => `${path}.skills[${j}].skill`),
      ...findUnknown(topicKeys, topics, 'тема', (j) => `${path}.topics[${j}].topic`),
      ...findDuplicates(skillKeys, (j) => `${path}.skills[${j}].skill`),
      ...findDuplicates(topicKeys, (j) => `${path}.topics[${j}].topic`),
    );
    if (profile.topics.filter((t) => t.isBase).length > MAX_BASE_TOPICS) {
      issues.push({
        path: `${path}.topics`,
        message: `Базових тем має бути не більше ${MAX_BASE_TOPICS}`,
      });
    }
  });

  // Граф після імпорту: теми з пакета замінюють свої передумови в БД.
  const graph = new Map([...state.topics].map(([key, topic]) => [key, topic.prerequisites]));
  for (const topic of content.topics) graph.set(topic.key, topic.prerequisites);
  const cycle = findCycle(graph);
  if (cycle) {
    issues.push({ path: 'topics', message: `Цикл залежностей: ${cycle.join(' → ')}` });
  }

  issues.push(...findFixedProfileChanges(content, state), ...findBankShortages(content, state));
  return issues;
}

export function validateVacancies(
  { vacancies }: VacanciesPackage,
  known: { professions: ReadonlySet<string>; skills: ReadonlySet<string> },
): ImportIssue[] {
  const issues = findDuplicates(
    vacancies.map((v) => JSON.stringify([v.source, v.externalId])),
    (i) => `vacancies[${i}]`,
  );
  vacancies.forEach((vacancy, i) => {
    const path = `vacancies[${i}]`;
    issues.push(
      ...findUnknown([vacancy.profession], known.professions, 'професія', () => `${path}.profession`),
      ...findUnknown(vacancy.skills, known.skills, 'навичка', (j) => `${path}.skills[${j}]`),
      ...findDuplicates(vacancy.skills, (j) => `${path}.skills[${j}]`),
    );
  });
  return issues;
}

export function sameTopic(a: TopicState, b: TopicState): boolean {
  return a.name === b.name && sameTopicStructure(a, b);
}

export function sameRequirements(
  a: Pick<ProfileState, 'skills' | 'topics'>,
  b: Pick<ProfileState, 'skills' | 'topics'>,
): boolean {
  return (
    sameSet(
      a.skills.map((s) => `${s.skill}:${s.expertWeight}`),
      b.skills.map((s) => `${s.skill}:${s.expertWeight}`),
    ) &&
    sameSet(
      a.topics.map((t) => `${t.topic}:${t.requiredLevel}:${t.isBase}`),
      b.topics.map((t) => `${t.topic}:${t.requiredLevel}:${t.isBase}`),
    )
  );
}

export function sameSet(a: string[], b: string[]): boolean {
  const set = new Set(a);
  return a.length === b.length && b.every((item) => set.has(item));
}

/** Вимоги, ваги й залежності опублікованих (і згодом архівованих) профілів незмінні. */
function findFixedProfileChanges(content: ContentPackage, state: CatalogState): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const fixedProfiles = [...state.profiles].filter(([, profile]) => profile.status !== 'DRAFT');

  content.profiles.forEach((profile, i) => {
    const key = profileKey(profile.profession, profile.level);
    const current = state.profiles.get(key);
    if (current && current.status !== 'DRAFT' && !sameRequirements(current, profile)) {
      issues.push({
        path: `profiles[${i}]`,
        message: `Профіль ${key} має стан ${current.status}: його вимоги й ваги не можна змінювати`,
      });
    }
  });

  content.topics.forEach((topic, i) => {
    const current = state.topics.get(topic.key);
    if (!current || sameTopicStructure(current, topic)) return;

    const users = fixedProfiles
      .filter(([, profile]) => profile.topics.some((t) => t.topic === topic.key))
      .map(([key]) => key);
    if (users.length > 0) {
      issues.push({
        path: `topics[${i}]`,
        message: `Навичку й передумови теми "${topic.key}" не можна змінювати: її використовує ${users.join(', ')}`,
      });
    }
  });
  return issues;
}

/**
 * Пакет не може зменшити банк теми Published-профілю нижче мінімуму. Порівнюємо стан
 * після всього пакета, тому заміну питання можна імпортувати разом із його вимкненням.
 */
function findBankShortages(content: ContentPackage, state: CatalogState): ImportIssue[] {
  const questions = new Map(state.questions);
  for (const question of content.questions) questions.set(question.key, question);
  const materials = new Map(state.materials);
  for (const material of content.materials) materials.set(material.key, material);

  const published = [...state.profiles.values()].filter(({ status }) => status === 'PUBLISHED');
  const topics = new Set(published.flatMap((profile) => profile.topics.map((t) => t.topic)));

  return [...topics].flatMap((topic) => {
    const before = checkTopicBank(topic, state.questions.values(), state.materials.values());
    const after = checkTopicBank(topic, questions.values(), materials.values());
    return after
      .filter(({ count, min }, i) => count < min && count < before[i]!.count)
      .map(({ list, label, count, min }) => ({
        path: list,
        message: `Тема "${topic}" опублікованого профілю: ${label} — залишиться ${count}, потрібно щонайменше ${min}`,
      }));
  });
}

function sameTopicStructure(
  a: Pick<TopicState, 'skill' | 'prerequisites'>,
  b: Pick<TopicState, 'skill' | 'prerequisites'>,
): boolean {
  return a.skill === b.skill && sameSet(a.prerequisites, b.prerequisites);
}

function findDuplicates(values: string[], path: (index: number) => string): ImportIssue[] {
  const seen = new Set<string>();
  return values.flatMap((value, i) => {
    if (seen.has(value)) return [{ path: path(i), message: `Дублікат: ${value}` }];
    seen.add(value);
    return [];
  });
}

function findUnknown(
  values: string[],
  known: ReadonlySet<string>,
  label: string,
  path: (index: number) => string,
): ImportIssue[] {
  return values.flatMap((value, i) =>
    known.has(value) ? [] : [{ path: path(i), message: `Невідома ${label}: ${value}` }],
  );
}

/** Повертає перший знайдений цикл (початкова вершина повторюється в кінці) або null. */
export function findCycle(graph: ReadonlyMap<string, string[]>): string[] | null {
  const done = new Set<string>();
  const stack: string[] = [];

  function visit(node: string): string[] | null {
    if (done.has(node)) return null;
    const start = stack.indexOf(node);
    if (start !== -1) return [...stack.slice(start), node];

    stack.push(node);
    for (const next of graph.get(node) ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    stack.pop();
    done.add(node);
    return null;
  }

  for (const node of graph.keys()) {
    const cycle = visit(node);
    if (cycle) return cycle;
  }
  return null;
}

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findReadinessIssues } from '../content/readiness.js';
import { contentSchema, parsePackage, type ContentPackage } from './schemas.js';
import { findCycle, profileKey, validateContent, type CatalogState } from './validate.js';

const readContent = (name: string) =>
  parsePackage(
    contentSchema,
    JSON.parse(readFileSync(new URL(`../../../data/${name}`, import.meta.url), 'utf8')) as unknown,
  );
const content = readContent('content.json');
const pilotContent = readContent('content.pilot.json');
// Пакети поверх основного каталогу в порядку імпорту: кожен може спиратися на попередні.
const packages: {
  name: string;
  content: ContentPackage;
  topicCounts: [trainee: number, junior: number];
  /** Питань на рівень складності, якщо їх більше за три. */
  perLevel: Record<string, number>;
}[] = [
  {
    name: 'Backend (Node.js)',
    content: readContent('content.backend-nodejs.json'),
    topicCounts: [8, 13],
    perLevel: {},
  },
  {
    name: 'Data Analyst',
    content: readContent('content.data-analyst.json'),
    topicCounts: [8, 10],
    perLevel: { 'spreadsheets-basics': 5, 'statistics-basics': 5, 'data-viz-basics': 5 },
  },
  {
    name: 'Full Stack',
    content: readContent('content.full-stack.json'),
    topicCounts: [12, 17],
    perLevel: {},
  },
  {
    name: 'AI/ML Engineer',
    content: readContent('content.ai-ml-engineer.json'),
    topicCounts: [8, 11],
    perLevel: {},
  },
];
const topics = new Map(content.topics.map((topic) => [topic.key, topic]));
const emptyState: CatalogState = {
  professions: new Map(),
  skills: new Map(),
  topics: new Map(),
  profiles: new Map(),
  questions: new Map(),
  materials: new Map(),
};

describe('KAN-13: каталог Frontend', () => {
  it('відповідає контракту імпортера та не має помилкових посилань і циклів', () => {
    expect(validateContent(content, emptyState)).toEqual([]);
    expect(
      findCycle(new Map(content.topics.map((topic) => [topic.key, topic.prerequisites]))),
    ).toBeNull();
    expect(content.professions).toHaveLength(5);
    expect(content.topics).toHaveLength(10);
  });

  it('обидва профілі охоплюють десять тем і замкнені за передумовами', () => {
    expect(
      content.profiles.map(({ profession, level }) => `${profession}/${level}`).sort(),
    ).toEqual(['frontend/JUNIOR', 'frontend/TRAINEE']);

    for (const profile of content.profiles) {
      const includedTopics = new Set(profile.topics.map(({ topic }) => topic));
      const includedSkills = new Set(profile.skills.map(({ skill }) => skill));
      expect(includedTopics.size).toBe(10);
      expect(profile.topics.filter(({ isBase }) => isBase)).toHaveLength(4);

      for (const key of includedTopics) {
        const topic = topics.get(key);
        expect(topic).toBeDefined();
        expect(includedSkills.has(topic!.skill)).toBe(true);
        for (const prerequisite of topic!.prerequisites) {
          expect(includedTopics.has(prerequisite)).toBe(true);
        }
      }
    }
  });

  it('пілотні HTML і CSS утворюють замкнену двотемну пару', () => {
    expect(validateContent(pilotContent, emptyState)).toEqual([]);
    expect(pilotContent.profiles.map(({ profession, level }) => `${profession}/${level}`)).toEqual([
      'frontend-pilot/TRAINEE',
    ]);
    const pilot = new Set(pilotContent.profiles[0]!.topics.map(({ topic }) => topic));
    expect(pilot).toEqual(new Set(['html-basics', 'css-basics']));
    for (const topic of pilotContent.topics) {
      expect(content.topics.find(({ key }) => key === topic.key)).toEqual(topic);
      expect(topic.prerequisites.every((prerequisite) => pilot.has(prerequisite))).toBe(true);
    }
    const trainee = content.profiles.find(({ level }) => level === 'TRAINEE')!;
    for (const requirement of pilotContent.profiles[0]!.topics) {
      expect(trainee.topics.find(({ topic }) => topic === requirement.topic)).toEqual(requirement);
    }
  });

  it('пілот не перезаписує професії та профілі основного каталогу', () => {
    const professions = new Set(content.professions.map(({ key }) => key));
    expect(pilotContent.professions.some(({ key }) => professions.has(key))).toBe(false);
    expect(pilotContent.profiles.some(({ profession }) => professions.has(profession))).toBe(false);
  });
});

const byKey = <T extends { key: string }>(items: T[]) =>
  new Map(items.map((item) => [item.key, item]));

/** Каталог після імпорту пакетів; усі їхні профілі вже опубліковано. */
const importedState = (imported: ContentPackage[]): CatalogState => ({
  professions: new Map(imported.flatMap((p) => p.professions.map(({ key, name }) => [key, name]))),
  skills: new Map(imported.flatMap((p) => p.skills.map(({ key, name }) => [key, name]))),
  topics: byKey(imported.flatMap((p) => p.topics)),
  profiles: new Map(
    imported
      .flatMap((p) => p.profiles)
      .map((profile) => [
        profileKey(profile.profession, profile.level),
        { ...profile, status: 'PUBLISHED' as const },
      ]),
  ),
  questions: byKey(imported.flatMap((p) => p.questions)),
  materials: byKey(imported.flatMap((p) => p.materials)),
});

describe.each(
  packages.map((item, index) => ({
    ...item,
    before: [content, ...packages.slice(0, index).map((previous) => previous.content)],
  })),
)('пакет $name', ({ content: added, before, topicCounts }) => {
  it('імпортується поверх попередніх пакетів, але не без основного каталогу', () => {
    expect(validateContent(added, importedState(before))).toEqual([]);
    expect(validateContent(added, emptyState)).not.toEqual([]);
  });

  it('містить лише нові записи й не торкається спільного контенту', () => {
    for (const list of ['professions', 'skills', 'topics', 'questions', 'materials'] as const) {
      const shared = new Set(before.flatMap((p) => p[list].map(({ key }) => key)));
      expect(
        added[list].filter(({ key }) => shared.has(key)),
        list,
      ).toEqual([]);
    }
    const prompts = new Set(before.flatMap((p) => p.questions.map(({ prompt }) => prompt)));
    expect(added.questions.filter(({ prompt }) => prompts.has(prompt))).toEqual([]);
  });

  it('обидва профілі готові до публікації', () => {
    const state = importedState([...before, added]);
    const levels = ['TRAINEE', 'JUNIOR'] as const;
    const profiles = levels.map((level) => added.profiles.find((item) => item.level === level)!);
    expect(profiles.map(({ topics }) => topics.length)).toEqual(topicCounts);
    for (const profile of profiles) {
      const key = profileKey(profile.profession, profile.level);
      const drafts = new Map([[key, { ...profile, status: 'DRAFT' as const }]]);
      expect(findReadinessIssues(key, { ...state, profiles: drafts }), key).toEqual([]);
    }
  });

  it('вимоги Junior не нижчі за Trainee', () => {
    const [trainee, junior] = (['TRAINEE', 'JUNIOR'] as const).map((level) =>
      added.profiles.find((profile) => profile.level === level)!,
    );
    const levels = new Map(junior!.topics.map((t) => [t.topic, t.requiredLevel]));
    for (const { topic, requiredLevel } of trainee!.topics) {
      expect(levels.get(topic), topic).toBeGreaterThanOrEqual(requiredLevel);
    }
  });
});

const topicSizes = (bank: ContentPackage, perLevel: Record<string, number>) =>
  bank.topics.map(({ key }): [string, number] => [key, perLevel[key] ?? 3]);

describe.each([
  { name: 'KAN-21: пілотний банк', bank: pilotContent, perLevel: { 'html-basics': 5 } },
  { name: 'KAN-24: повний банк', bank: content, perLevel: { 'html-basics': 5 } },
  ...packages.map((item) => ({ ...item, name: `банк ${item.name}`, bank: item.content })),
])('$name', ({ bank, perLevel }) => {
  const { questions, materials } = bank;
  const count = (topic: string, purpose: string, difficulty?: number) =>
    questions.filter(
      (question) =>
        question.topic === topic &&
        question.purpose === purpose &&
        (difficulty === undefined || question.difficulty === difficulty),
    ).length;

  it.each(topicSizes(bank, perLevel))('%s має достатньо питань і матеріалів', (topic, perLevel) => {
    expect([1, 2, 3, 4, 5].map((level) => count(topic, 'DIAGNOSTIC', level))).toEqual(
      Array(5).fill(perLevel),
    );
    expect(count(topic, 'PRACTICE')).toBeGreaterThanOrEqual(2);
    expect(
      materials.some((material) => material.topic === topic && material.type === 'ARTICLE'),
    ).toBe(true);
  });

  it('не має однакових питань', () => {
    expect(new Set(questions.map(({ prompt }) => prompt)).size).toBe(questions.length);
  });

  it('містить обидва формати, а multiple choice завжди підказує про кілька відповідей', () => {
    const hasHint = (prompt: string) => prompt.includes('Оберіть усі правильні варіанти');
    expect(new Set(questions.map(({ format }) => format)).size).toBe(2);
    for (const { key, format, prompt } of questions) {
      expect(hasHint(prompt), key).toBe(format === 'MULTIPLE');
    }
  });
});

it('KAN-24: HTML і CSS у повному банку збігаються з пілотними', () => {
  const pilot = new Set(pilotContent.topics.map(({ key }) => key));
  const ofPilot = <T extends { key: string; topic: string }>(items: T[]) =>
    new Map(items.filter(({ topic }) => pilot.has(topic)).map((item) => [item.key, item]));
  expect(ofPilot(content.questions)).toEqual(ofPilot(pilotContent.questions));
  expect(ofPilot(content.materials)).toEqual(ofPilot(pilotContent.materials));
});

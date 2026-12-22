import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findReadinessIssues } from '../content/readiness.js';
import { contentSchema, parsePackage } from './schemas.js';
import { findCycle, profileKey, validateContent, type CatalogState } from './validate.js';

const readContent = (name: string) =>
  parsePackage(
    contentSchema,
    JSON.parse(readFileSync(new URL(`../../../data/${name}`, import.meta.url), 'utf8')) as unknown,
  );
const content = readContent('content.json');
const pilotContent = readContent('content.pilot.json');
const backendContent = readContent('content.backend-nodejs.json');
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
    expect(findCycle(new Map(content.topics.map((topic) => [topic.key, topic.prerequisites])))).toBeNull();
    expect(content.professions).toHaveLength(5);
    expect(content.topics).toHaveLength(10);
  });

  it('обидва профілі охоплюють десять тем і замкнені за передумовами', () => {
    expect(content.profiles.map(({ profession, level }) => `${profession}/${level}`).sort()).toEqual([
      'frontend/JUNIOR',
      'frontend/TRAINEE',
    ]);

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
      expect(trainee.topics.find(({ topic }) => topic === requirement.topic)).toEqual(
        requirement,
      );
    }
  });

  it('пілот не перезаписує професії та профілі основного каталогу', () => {
    const professions = new Set(content.professions.map(({ key }) => key));
    expect(pilotContent.professions.some(({ key }) => professions.has(key))).toBe(false);
    expect(pilotContent.profiles.some(({ profession }) => professions.has(profession))).toBe(false);
  });
});

describe('KAN-45: пакет Backend (Node.js)', () => {
  const byKey = <T extends { key: string }>(items: T[]) =>
    new Map(items.map((item) => [item.key, item]));
  // Основний каталог із вже опублікованими профілями Frontend.
  const published: CatalogState = {
    professions: new Map(content.professions.map(({ key, name }) => [key, name])),
    skills: new Map(content.skills.map(({ key, name }) => [key, name])),
    topics,
    profiles: new Map(
      content.profiles.map((profile) => [
        profileKey(profile.profession, profile.level),
        { ...profile, status: 'PUBLISHED' as const },
      ]),
    ),
    questions: byKey(content.questions),
    materials: byKey(content.materials),
  };

  it('імпортується поверх опублікованого Frontend, але не без основного каталогу', () => {
    expect(validateContent(backendContent, published)).toEqual([]);
    expect(validateContent(backendContent, emptyState)).not.toEqual([]);
  });

  it('містить лише нові записи й не торкається спільного контенту', () => {
    for (const list of ['professions', 'skills', 'topics', 'questions', 'materials'] as const) {
      const shared = new Set(content[list].map(({ key }) => key));
      expect(backendContent[list].filter(({ key }) => shared.has(key)), list).toEqual([]);
    }
    const prompts = new Set(content.questions.map(({ prompt }) => prompt));
    expect(backendContent.questions.filter(({ prompt }) => prompts.has(prompt))).toEqual([]);
  });

  it.each([
    ['TRAINEE', 8],
    ['JUNIOR', 13],
  ] as const)('профіль %s готовий до публікації та має %i тем', (level, topicCount) => {
    const profile = backendContent.profiles.find((item) => item.level === level)!;
    const key = profileKey(profile.profession, level);
    expect(profile.topics).toHaveLength(topicCount);
    expect(
      findReadinessIssues(key, {
        ...published,
        topics: new Map([...topics, ...byKey(backendContent.topics)]),
        profiles: new Map([[key, { ...profile, status: 'DRAFT' }]]),
        questions: new Map([...published.questions, ...byKey(backendContent.questions)]),
        materials: new Map([...published.materials, ...byKey(backendContent.materials)]),
      }),
    ).toEqual([]);
  });

  it('вимоги Junior не нижчі за Trainee', () => {
    const [trainee, junior] = (['TRAINEE', 'JUNIOR'] as const).map(
      (level) => backendContent.profiles.find((profile) => profile.level === level)!,
    );
    const levels = new Map(junior!.topics.map((t) => [t.topic, t.requiredLevel]));
    for (const { topic, requiredLevel } of trainee!.topics) {
      expect(levels.get(topic), topic).toBeGreaterThanOrEqual(requiredLevel);
    }
  });
});

const tenTopics = content.topics.map(({ key }) => [key, key === 'html-basics' ? 5 : 3] as const);

describe.each([
  ['KAN-21: пілотний банк', pilotContent, tenTopics.slice(0, 2)],
  ['KAN-24: повний банк', content, tenTopics],
  ['KAN-45: банк Backend', backendContent, backendContent.topics.map(({ key }) => [key, 3] as const)],
])('%s', (_name, { questions, materials }, bankTopics) => {
  const count = (topic: string, purpose: string, difficulty?: number) =>
    questions.filter(
      (question) =>
        question.topic === topic &&
        question.purpose === purpose &&
        (difficulty === undefined || question.difficulty === difficulty),
    ).length;

  it.each(bankTopics)('%s має достатньо питань і матеріалів', (topic, perLevel) => {
    expect([1, 2, 3, 4, 5].map((level) => count(topic, 'DIAGNOSTIC', level))).toEqual(
      Array(5).fill(perLevel),
    );
    expect(count(topic, 'PRACTICE')).toBeGreaterThanOrEqual(2);
    expect(materials.some((material) => material.topic === topic && material.type === 'ARTICLE')).toBe(true);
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

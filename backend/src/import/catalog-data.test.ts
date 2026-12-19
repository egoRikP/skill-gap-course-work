import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contentSchema, materialSchema, parsePackage, questionSchema } from './schemas.js';
import { z } from '../validation.js';
import { findCycle, validateContent, type CatalogState } from './validate.js';

const readData = (name: string) =>
  JSON.parse(readFileSync(new URL(`../../../data/${name}`, import.meta.url), 'utf8')) as unknown;
const content = parsePackage(contentSchema, readData('content.json'));
const pilotContent = parsePackage(
  contentSchema.extend({
    questions: z.array(questionSchema),
    materials: z.array(materialSchema),
  }),
  readData('content.pilot.json'),
);
const topics = new Map(content.topics.map((topic) => [topic.key, topic]));
const emptyState: CatalogState = {
  professions: new Map(),
  skills: new Map(),
  topics: new Map(),
  profiles: new Map(),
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

describe('KAN-21: пілотний банк', () => {
  const { questions, materials } = pilotContent;
  const count = (topic: string, purpose: string, difficulty?: number) =>
    questions.filter(
      (question) =>
        question.topic === topic &&
        question.purpose === purpose &&
        (difficulty === undefined || question.difficulty === difficulty),
    ).length;

  it('має достатньо питань і матеріалів для кожної теми', () => {
    for (const [topic, perLevel] of [
      ['html-basics', 5],
      ['css-basics', 3],
    ] as const) {
      expect([1, 2, 3, 4, 5].map((level) => count(topic, 'DIAGNOSTIC', level))).toEqual(
        Array(5).fill(perLevel),
      );
      expect(count(topic, 'PRACTICE')).toBeGreaterThanOrEqual(2);
      expect(materials.some((material) => material.topic === topic)).toBe(true);
    }
  });

  it('не має дублів і посилань на інші теми', () => {
    const pilotTopics = new Set(pilotContent.topics.map(({ key }) => key));
    const keys = [...questions, ...materials].map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(questions.map(({ prompt }) => prompt)).size).toBe(questions.length);
    expect([...questions, ...materials].every(({ topic }) => pilotTopics.has(topic))).toBe(true);
  });

  it('містить обидва формати, а multiple choice завжди підказує про кілька відповідей', () => {
    const hasHint = (prompt: string) => prompt.includes('Оберіть усі правильні варіанти');
    expect(new Set(questions.map(({ format }) => format)).size).toBe(2);
    for (const { key, format, prompt } of questions) {
      expect(hasHint(prompt), key).toBe(format === 'MULTIPLE');
    }
  });
});

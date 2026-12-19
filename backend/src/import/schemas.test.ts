import { describe, expect, it } from 'vitest';
import { ImportError, type ImportIssue } from './errors.js';
import {
  contentSchema,
  materialSchema,
  parseJson,
  parsePackage,
  questionSchema,
  vacanciesSchema,
} from './schemas.js';

function issuesOf(action: () => unknown): ImportIssue[] {
  try {
    action();
  } catch (error) {
    if (error instanceof ImportError) return error.issues;
    throw error;
  }
  return [];
}

const vacancy = {
  source: 'fixture',
  externalId: '1',
  title: 'Junior Frontend Developer',
  profession: 'frontend',
  level: 'JUNIOR',
  levelSource: 'EXPLICIT',
  publishedAt: '2023-05-10',
  skills: [],
  skillsProcessed: true,
};
const vacancyIssues = (changes: object) =>
  issuesOf(() => parsePackage(vacanciesSchema, { vacancies: [{ ...vacancy, ...changes }] }));

describe('parseJson', () => {
  it('читає JSON з BOM', () => {
    expect(parseJson('\uFEFF{"a":1}')).toEqual({ a: 1 });
  });

  it('пояснює синтаксичну помилку', () => {
    expect(issuesOf(() => parseJson('{'))[0]?.message).toContain('Некоректний JSON');
  });
});

describe('contentSchema', () => {
  it('дозволяє частковий пакет', () => {
    const skills = [{ key: 'html', name: 'HTML' }];
    expect(parsePackage(contentSchema, { skills })).toEqual({
      professions: [],
      skills,
      topics: [],
      profiles: [],
      questions: [],
      materials: [],
    });
  });

  it('повертає всі помилки з місцем у файлі', () => {
    const issues = issuesOf(() =>
      parsePackage(contentSchema, {
        skills: [{ key: 'Bad Key', name: '' }],
        topics: [{ key: 'a', name: 'A', skill: 'html' }],
        profiles: [
          {
            profession: 'frontend',
            level: 'JUNIOR',
            skills: [{ skill: 'html', expertWeight: 0 }],
            topics: [{ topic: 'a', requiredLevel: 6, isBase: false }],
          },
        ],
      }),
    );
    expect(issues.map((issue) => issue.path)).toEqual([
      'skills[0].key',
      'skills[0].name',
      'topics[0].prerequisites',
      'profiles[0].skills[0].expertWeight',
      'profiles[0].topics[0].requiredLevel',
    ]);
  });

  it('відхиляє невідомі поля, зокрема стан профілю', () => {
    const profile = { profession: 'a', level: 'JUNIOR', skills: [], topics: [] };
    expect(
      issuesOf(() =>
        parsePackage(contentSchema, { profiles: [{ ...profile, status: 'PUBLISHED' }] }),
      ),
    ).toHaveLength(1);
  });
});

describe('vacanciesSchema', () => {
  it('приймає коректну вакансію, зокрема без рівня й дати', () => {
    expect(vacancyIssues({})).toEqual([]);
    expect(vacancyIssues({ level: null, levelSource: 'UNKNOWN', publishedAt: null })).toEqual([]);
  });

  it.each([
    [{ level: null }, 'vacancies[0].level'],
    [{ levelSource: 'UNKNOWN' }, 'vacancies[0].level'],
    [{ publishedAt: '2023-02-30' }, 'vacancies[0].publishedAt'],
    [{ level: 'MIDDLE' }, 'vacancies[0].level'],
  ])('відхиляє %o', (changes, path) => {
    expect(vacancyIssues(changes).map((issue) => issue.path)).toEqual([path]);
  });
});

describe('questionSchema', () => {
  const question = {
    key: 'q-1',
    topic: 'html',
    purpose: 'DIAGNOSTIC',
    format: 'SINGLE',
    difficulty: 1,
    prompt: 'Питання',
    options: ['a', 'b', 'c'].map((key) => ({ key, text: `Варіант ${key}` })),
    correct: ['a'],
    explanation: null,
    source: 'https://example.com/',
    active: true,
  };
  const paths = (changes: object) =>
    issuesOf(() => parsePackage(questionSchema, { ...question, ...changes })).map(
      ({ path }) => path,
    );

  it('приймає коректні питання обох форматів', () => {
    expect(paths({})).toEqual([]);
    expect(paths({ format: 'MULTIPLE', correct: ['a', 'c'] })).toEqual([]);
    expect(paths({ purpose: 'PRACTICE', explanation: 'Бо так' })).toEqual([]);
  });

  it.each([
    ['кілька ключів у SINGLE', { correct: ['a', 'b'] }, 'correct'],
    ['один ключ у MULTIPLE', { format: 'MULTIPLE' }, 'correct'],
    ['повтор ключа', { format: 'MULTIPLE', correct: ['a', 'a', 'b'] }, 'correct'],
    ['невідомий ключ', { correct: ['d'] }, 'correct'],
    ['усі варіанти правильні', { format: 'MULTIPLE', correct: ['a', 'b', 'c'] }, 'correct'],
    [
      'однакові тексти варіантів',
      { options: ['a', 'b'].map((key) => ({ key, text: 'Те саме' })) },
      'options',
    ],
    ['практика без пояснення', { purpose: 'PRACTICE' }, 'explanation'],
    ['складність поза межами', { difficulty: 6 }, 'difficulty'],
    ['небезпечне джерело', { source: 'javascript:alert(1)' }, 'source'],
  ])('відхиляє: %s', (_name, changes, path) => {
    expect(paths(changes)).toEqual([path]);
  });
});

describe('materialSchema', () => {
  const material = { key: 'm-1', topic: 'html', title: 'Матеріал' };
  const isValid = (value: object) => materialSchema.safeParse({ ...material, ...value }).success;

  it('розрізняє статтю та посилання', () => {
    expect(isValid({ type: 'ARTICLE', body: 'Текст', source: 'https://example.com/' })).toBe(true);
    expect(isValid({ type: 'LINK', url: 'https://example.com/' })).toBe(true);
    expect(isValid({ type: 'LINK', body: 'Текст' })).toBe(false);
    expect(isValid({ type: 'LINK', url: 'http://example.com/' })).toBe(false);
  });
});

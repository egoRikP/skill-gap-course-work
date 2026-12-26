import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePackage, vacanciesSchema } from './schemas.js';
import { validateVacancies } from './validate.js';

const readData = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../data/${name}`, import.meta.url), 'utf8')) as unknown;
const readSample = (name: string) => parsePackage(vacanciesSchema, readData(name)).vacancies;
const vacancies = readSample('vacancies.2020-2023.json');
const aliases = readData('skill-aliases.json') as Record<string, string[]>;

describe('KAN-14: історична вибірка Frontend', () => {
  it('відповідає контракту імпортера та словнику навичок без дублікатів', () => {
    expect(
      validateVacancies(
        { vacancies },
        { professions: new Set(['frontend']), skills: new Set(Object.keys(aliases)) },
      ),
    ).toEqual([]);
    expect(vacancies.every((vacancy) => vacancy.profession === 'frontend')).toBe(true);
    expect(vacancies.every((vacancy) => vacancy.skillsProcessed)).toBe(true);
  });

  it('має понад 30 вакансій кожного рівня навіть без inferred-записів', () => {
    for (const level of ['TRAINEE', 'JUNIOR']) {
      const explicit = vacancies.filter(
        (vacancy) => vacancy.level === level && vacancy.levelSource === 'EXPLICIT',
      );
      expect(explicit.length).toBeGreaterThanOrEqual(30);
    }
    expect(vacancies.every((vacancy) => vacancy.publishedAt?.endsWith('-01'))).toBe(true);
  });

  it('розширення словника не змінило вибірки та частот навичок профілів', () => {
    const counts = (level: string) => {
      const own = vacancies.filter((vacancy) => vacancy.level === level);
      return [
        own.length,
        ...['html', 'css', 'javascript', 'react', 'git', 'typescript'].map(
          (skill) => own.filter(({ skills }) => skills.includes(skill)).length,
        ),
      ];
    };
    expect(counts('TRAINEE')).toEqual([102, 67, 72, 88, 56, 43, 33]);
    expect(counts('JUNIOR')).toEqual([1086, 702, 783, 879, 594, 483, 414]);
  });
});

describe('KAN-45: історична вибірка Backend (Node.js)', () => {
  const backend = readSample('vacancies.backend-nodejs.2020-2023.json');
  const backendAliases = readData('skill-aliases.backend-nodejs.json') as Record<string, string[]>;

  it('відповідає контракту імпортера та словникам навичок', () => {
    expect(
      validateVacancies(
        { vacancies: backend },
        {
          professions: new Set(['backend-nodejs']),
          skills: new Set([...Object.keys(aliases), ...Object.keys(backendAliases)]),
        },
      ),
    ).toEqual([]);
    expect(backend.every((vacancy) => vacancy.skillsProcessed)).toBe(true);
  });

  it('не перетинається з вибіркою Frontend: імпорт не перезапише її записів', () => {
    const frontend = new Set(vacancies.map(({ externalId }) => externalId));
    expect(backend.filter(({ externalId }) => frontend.has(externalId))).toEqual([]);
  });

  it('має понад 30 вакансій кожного рівня навіть без inferred-записів', () => {
    const explicit = (level: string) =>
      backend.filter((v) => v.level === level && v.levelSource === 'EXPLICIT').length;
    expect([explicit('TRAINEE'), explicit('JUNIOR')]).toEqual([31, 140]);
  });
});

/** Вибірка напряму: основний файл Stapply і доповнення з інших джерел. Frontend — базовий, тому без суфікса. */
const sampleName = (profession: string) =>
  profession === 'frontend' ? 'vacancies' : `vacancies.${profession}`;
const readMain = (profession: string) => readSample(`${sampleName(profession)}.json`);
const readAdditional = (profession: string) =>
  readSample(`${sampleName(profession)}.additional.json`);
const readCurrent = (profession: string) => [...readMain(profession), ...readAdditional(profession)];
const current = ['frontend', 'backend-nodejs', 'data-analyst', 'full-stack', 'ai-ml-engineer'];

describe.each(current)('вибірка 2025–2026: %s', (profession) => {
  const sample = readCurrent(profession);
  const known = ['backend-nodejs', 'stapply', 'data-analyst', 'ai-ml-engineer'].flatMap((name) =>
    Object.keys(readData(`skill-aliases.${name}.json`) as Record<string, string[]>),
  );

  it('відповідає контракту імпортера та словникам навичок', () => {
    const catalog = {
      professions: new Set([profession]),
      skills: new Set([...Object.keys(aliases), ...known]),
    };
    expect(validateVacancies({ vacancies: sample }, catalog)).toEqual([]);
    expect(sample.every((vacancy) => vacancy.skillsProcessed)).toBe(true);
  });

  it('містить лише вакансії 2025–2026 років із погоджених джерел', () => {
    expect(new Set(readMain(profession).map(({ source }) => source))).toEqual(
      new Set(['stapply-job-postings']),
    );
    const additional = new Set([
      'open-jobs-daily',
      'jobtech-historical-ads',
      'eu-tech-jobs',
      'job-market-intel-corpus',
    ]);
    expect(readAdditional(profession).filter(({ source }) => !additional.has(source))).toEqual([]);
    expect(sample.filter((v) => !/^202[56]-/.test(v.publishedAt ?? ''))).toEqual([]);
  });

  it.each(['TRAINEE', 'JUNIOR'])('рівень %s перевищує поріг ALG-01', (level) => {
    expect(sample.filter((v) => v.level === level).length).toBeGreaterThanOrEqual(30);
  });
});

it('вибірки 2025–2026 не мають спільних записів: імпорт одного напряму не перезапише інший', () => {
  const ids = current.flatMap((profession) =>
    readCurrent(profession).map(({ source, externalId }) => `${source}|${externalId}`),
  );
  expect(new Set(ids).size).toBe(ids.length);
});

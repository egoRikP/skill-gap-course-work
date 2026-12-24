import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePackage, vacanciesSchema } from './schemas.js';
import { validateVacancies } from './validate.js';

const readData = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../data/${name}`, import.meta.url), 'utf8')) as unknown;
const vacancies = parsePackage(vacanciesSchema, readData('vacancies.json')).vacancies;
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
  const backend = parsePackage(vacanciesSchema, readData('vacancies.backend-nodejs.json')).vacancies;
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

describe.each([{ profession: 'data-analyst', dictionaries: ['data-analyst'] }])(
  'вибірка 2025–2026: $profession',
  ({ profession, dictionaries }) => {
    const sample = parsePackage(
      vacanciesSchema,
      readData(`vacancies.${profession}.json`),
    ).vacancies;
    const known = ['backend-nodejs', ...dictionaries].flatMap((name) =>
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

    it('містить лише вакансії 2025–2026 років зі Stapply', () => {
      expect(new Set(sample.map(({ source }) => source))).toEqual(
        new Set(['stapply-job-postings']),
      );
      expect(sample.filter((v) => !/^202[56]-/.test(v.publishedAt ?? ''))).toEqual([]);
    });

    it.each(['TRAINEE', 'JUNIOR'])('рівень %s перевищує поріг ALG-01', (level) => {
      expect(sample.filter((v) => v.level === level).length).toBeGreaterThanOrEqual(30);
    });
  },
);

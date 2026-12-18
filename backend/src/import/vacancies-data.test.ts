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
});

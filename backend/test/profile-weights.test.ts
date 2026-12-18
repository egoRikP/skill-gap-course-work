import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';
import { importVacancies } from '../src/import/import-vacancies.js';
import type { VacanciesPackage } from '../src/import/schemas.js';
import { calculateProfileWeights } from '../src/market/profile-weights.js';

type VacancyInput = VacanciesPackage['vacancies'][number];

const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);
const junior = { profession: 'frontend', level: 'JUNIOR' as const };

let nextId = 1;
const vacancies = (count: number, changes: Partial<VacancyInput> = {}): VacancyInput[] =>
  Array.from({ length: count }, () => ({
    source: 'a',
    externalId: String(nextId++),
    title: 'Frontend Developer',
    profession: 'frontend',
    level: 'JUNIOR',
    levelSource: 'EXPLICIT',
    publishedAt: '2023-05-10',
    skills: ['javascript'],
    skillsProcessed: true,
    ...changes,
  }));

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills RESTART IDENTITY CASCADE`;
  await importContent(prisma, content);
});

afterAll(() => prisma.$disconnect());

describe('calculateProfileWeights', () => {
  it('рахує ваги за імпортованими вакансіями потрібного рівня', async () => {
    await importVacancies(prisma, {
      vacancies: [
        ...vacancies(30),
        ...vacancies(10, { skills: [], levelSource: 'INFERRED' }),
        ...vacancies(5, { skillsProcessed: false }),
        ...vacancies(5, { level: 'TRAINEE' }),
        ...vacancies(5, { level: null, levelSource: 'UNKNOWN' }),
      ],
    });

    const { sampleSize, weights } = await calculateProfileWeights(prisma, junior);
    expect(sampleSize).toBe(40);
    // html: E=0,8, D=0; javascript: E=1, D=30/40
    expect(weights).toEqual([
      { skill: 'html', vacancyCount: 0, marketShare: 0, expertWeight: 0.8, weight: 0.4 },
      { skill: 'javascript', vacancyCount: 30, marketShare: 0.75, expertWeight: 1, weight: 0.875 },
    ]);
  });

  it('фільтрує за джерелом і періодом включно з межами', async () => {
    await importVacancies(prisma, {
      vacancies: [
        ...vacancies(1, { publishedAt: '2023-01-01' }),
        ...vacancies(1, { publishedAt: '2023-01-31' }),
        ...vacancies(1, { publishedAt: '2023-02-01' }),
        ...vacancies(1, { publishedAt: null }),
        ...vacancies(1, { publishedAt: '2023-01-15', source: 'b' }),
      ],
    });
    const size = async (filter: object) =>
      (await calculateProfileWeights(prisma, { ...junior, ...filter })).sampleSize;
    const january = {
      publishedFrom: new Date('2023-01-01'),
      publishedTo: new Date('2023-01-31'),
    };

    expect(await size({})).toBe(5);
    expect(await size({ source: 'a' })).toBe(4);
    expect(await size(january)).toBe(3);
    expect(await size({ ...january, source: 'a' })).toBe(2);
  });

  it('без вакансій повертає експертні ваги', async () => {
    const { sampleSize, weights } = await calculateProfileWeights(prisma, junior);
    expect(sampleSize).toBe(0);
    expect(weights.map((w) => [w.marketShare, w.weight])).toEqual([
      [null, 0.8],
      [null, 1],
    ]);
  });

  it('повідомляє про відсутній профіль', async () => {
    await expect(
      calculateProfileWeights(prisma, { profession: 'frontend', level: 'TRAINEE' }),
    ).rejects.toThrow('frontend/TRAINEE');
  });
});

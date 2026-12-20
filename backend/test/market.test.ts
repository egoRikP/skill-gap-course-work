import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';
import { importVacancies } from '../src/import/import-vacancies.js';
import type { VacanciesPackage } from '../src/import/schemas.js';
import { jwtSecret } from './access.js';

type VacancyInput = VacanciesPackage['vacancies'][number];

const app = createApp({ prisma, appOrigin: 'http://localhost:5173', jwtSecret });
const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);

let nextId = 1;
const vacancies = (count: number, changes: Partial<VacancyInput> = {}): VacancyInput[] =>
  Array.from({ length: count }, () => ({
    source: 'a',
    externalId: String(nextId++),
    title: 'Frontend Developer',
    profession: 'frontend',
    level: 'JUNIOR',
    levelSource: 'EXPLICIT',
    publishedAt: '2022-05-01',
    skills: ['javascript'],
    skillsProcessed: true,
    ...changes,
  }));

const analytics = (query: object) =>
  request(app)
    .get('/api/market/analytics')
    .query({ profession: 'frontend', level: 'JUNIOR', ...query });

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills RESTART IDENTITY CASCADE`;
  await importContent(prisma, content);
});

afterAll(() => prisma.$disconnect());

describe('GET /api/market/professions', () => {
  it('повертає лише професії з опрацьованими вакансіями відомого рівня', async () => {
    await prisma.profession.createMany({
      data: [
        { key: 'empty', name: 'Без вакансій' },
        { key: 'raw', name: 'Без опрацьованих' },
      ],
    });
    await importVacancies(prisma, {
      vacancies: [
        ...vacancies(1),
        ...vacancies(1, { level: 'TRAINEE', publishedAt: '2023-01-01' }),
        ...vacancies(1, { publishedAt: null }),
        ...vacancies(1, { publishedAt: '2019-01-01', level: null, levelSource: 'UNKNOWN' }),
        ...vacancies(1, { profession: 'raw', skillsProcessed: false }),
      ],
    });

    const response = await request(app).get('/api/market/professions');
    expect(response.status).toBe(200);
    expect(response.body.professions).toEqual([
      {
        key: 'frontend',
        name: expect.any(String),
        levels: ['TRAINEE', 'JUNIOR'],
        years: [2023, 2022],
      },
    ]);
  });

  it('без вакансій повертає порожній список', async () => {
    const response = await request(app).get('/api/market/professions');
    expect(response.body).toEqual({ professions: [] });
  });
});

describe('GET /api/market/analytics', () => {
  it('рахує частоти за опрацьованими вакансіями й описує вибірку', async () => {
    await importVacancies(prisma, {
      vacancies: [
        ...vacancies(2, { skills: ['javascript', 'html'] }),
        ...vacancies(1, { publishedAt: '2021-12-01', source: 'b' }),
        ...vacancies(1, { skills: [] }),
        ...vacancies(1, { skillsProcessed: false, publishedAt: '2010-01-01', source: 'c' }),
        ...vacancies(1, { level: 'TRAINEE' }),
      ],
    });

    const response = await analytics({});
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      sampleSize: 4,
      minSampleSize: 30,
      sources: ['a', 'b'],
      period: { from: '2021-12', to: '2022-05' },
      skills: [
        { key: 'javascript', vacancyCount: 3, share: 0.75 },
        { key: 'html', vacancyCount: 2, share: 0.5 },
      ],
    });
  });

  it('фільтрує за роком включно з межами', async () => {
    await importVacancies(prisma, {
      vacancies: ['2021-12-31', '2022-01-01', '2022-12-31', '2023-01-01', null].flatMap(
        (publishedAt) => vacancies(1, { publishedAt }),
      ),
    });
    const response = await analytics({ year: 2022 });
    expect(response.body).toMatchObject({
      sampleSize: 2,
      period: { from: '2022-01', to: '2022-12' },
    });
  });

  it('порожня вибірка не є помилкою', async () => {
    const response = await analytics({});
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ sampleSize: 0, sources: [], period: null, skills: [] });
  });

  it('відхиляє некоректні фільтри та невідому професію', async () => {
    const invalid = await analytics({ level: 'SENIOR', year: 'abc' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.issues.map((issue: { path: string }) => issue.path)).toEqual([
      'level',
      'year',
    ]);

    const unknown = await analytics({ profession: 'unknown' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('PROFESSION_NOT_FOUND');
  });
});

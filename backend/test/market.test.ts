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
        skills: [{ key: 'javascript', name: 'JavaScript' }],
        profiles: [],
      },
    ]);
  });

  it('називає опубліковані профілі та навички, які в них вивчають', async () => {
    await importVacancies(prisma, { vacancies: vacancies(1) });
    const { topics, level } = await prisma.professionProfile.findFirstOrThrow({
      where: { profession: { key: 'frontend' } },
      include: { topics: { include: { topic: { include: { skill: true } } } } },
    });
    const draft = await request(app).get('/api/market/professions');
    expect(draft.body.professions[0].profiles).toEqual([]);

    await prisma.professionProfile.updateMany({
      where: { profession: { key: 'frontend' }, level },
      data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
    });
    const response = await request(app).get('/api/market/professions');
    const skills = [...new Set(topics.map(({ topic }) => topic.skill.key))].sort();
    expect(skills.length).toBeGreaterThan(0);
    expect(response.body.professions[0].profiles).toEqual([{ level, skills }]);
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
      pairs: [
        {
          skills: [
            { key: 'javascript', name: 'JavaScript' },
            { key: 'html', name: 'HTML' },
          ],
          vacancyCount: 2,
          share: 0.5,
        },
      ],
      triples: [],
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

describe('GET /api/market/combinations', () => {
  const combinations = (query: object) =>
    request(app)
      .get('/api/market/combinations')
      .query({ profession: 'frontend', level: 'JUNIOR', ...query });

  beforeEach(() => prisma.skill.create({ data: { key: 'css', name: 'CSS' } }));

  it('рахує спільні згадки та супутні навички в межах фільтрів', async () => {
    await importVacancies(prisma, {
      vacancies: [
        ...vacancies(1, { skills: ['javascript', 'html', 'css'] }),
        ...vacancies(1, { skills: ['javascript', 'html'] }),
        ...vacancies(2, { skills: ['css'] }),
        ...vacancies(1, { skills: ['javascript', 'html'], publishedAt: '2021-01-01' }),
        ...vacancies(1, { skills: ['javascript', 'html'], level: 'TRAINEE' }),
      ],
    });

    const response = await combinations({ skills: 'javascript,html,javascript', year: 2022 });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      sampleSize: 4,
      minSampleSize: 30,
      skills: [
        { key: 'javascript', name: 'JavaScript' },
        { key: 'html', name: 'HTML' },
      ],
      vacancyCount: 2,
      share: 0.5,
      companions: [{ key: 'css', name: 'CSS', vacancyCount: 1, confidence: 0.5, share: 0.75 }],
    });
  });

  it('навичка без згадок і порожня вибірка не є помилкою', async () => {
    const empty = await combinations({ skills: 'css' });
    expect(empty.body).toMatchObject({ sampleSize: 0, vacancyCount: 0, share: null });

    await importVacancies(prisma, { vacancies: vacancies(1) });
    const unused = await combinations({ skills: 'css' });
    expect(unused.status).toBe(200);
    expect(unused.body).toMatchObject({ vacancyCount: 0, share: 0, companions: [] });
  });

  it('відхиляє порожній набір, невідомі навичку та професію', async () => {
    expect((await combinations({})).status).toBe(400);
    expect((await combinations({ skills: ',' })).status).toBe(400);
    const skill = await combinations({ skills: 'javascript,cobol' });
    expect(skill.status).toBe(404);
    expect(skill.body.error.code).toBe('SKILL_NOT_FOUND');
    const profession = await combinations({ skills: 'javascript', profession: 'unknown' });
    expect(profession.body.error.code).toBe('PROFESSION_NOT_FOUND');
  });
});

describe('GET /api/market/trends', () => {
  const trends = (query: object = {}) =>
    request(app)
      .get('/api/market/trends')
      .query({ profession: 'frontend', level: 'JUNIOR', ...query });

  it('рахує роки, а вибірка й джерела відповідають лише вакансіям із датою', async () => {
    await importVacancies(prisma, {
      vacancies: [
        ...vacancies(3, { publishedAt: '2020-01-01' }),
        ...vacancies(1, { publishedAt: '2020-12-31', skills: ['html'] }),
        ...vacancies(2, { publishedAt: '2022-05-01', skills: ['html'], source: 'b' }),
        ...vacancies(1, { publishedAt: '2023-05-01', level: 'TRAINEE', source: 'c' }),
        ...vacancies(2, { publishedAt: null, source: 'd' }),
        ...vacancies(1, { publishedAt: null, skillsProcessed: false }),
        ...vacancies(1, { publishedAt: '2010-01-01', skillsProcessed: false }),
      ],
    });

    const response = await trends({ skills: 'javascript', year: 2020 });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      sampleSize: 6,
      minSampleSize: 30,
      undatedCount: 2,
      sources: ['a', 'b'],
      period: { from: '2020-01', to: '2022-05' },
      skills: [{ key: 'javascript', name: 'JavaScript' }],
    });
    const none = { key: 'javascript', vacancyCount: 0 };
    expect(response.body.years).toEqual([
      { year: 2020, sampleSize: 4, coveredMonths: [1, 12], isPartial: true, skills: [{ key: 'javascript', vacancyCount: 3, share: 0.75 }] },
      { year: 2021, sampleSize: 0, coveredMonths: [], isPartial: false, skills: [{ ...none, share: null }] },
      { year: 2022, sampleSize: 2, coveredMonths: [5], isPartial: true, skills: [{ ...none, share: 0 }] },
      { year: 2023, sampleSize: 0, coveredMonths: [5], isPartial: true, skills: [{ ...none, share: null }] },
    ]);

    // Той самий рік в огляді ринку має таку саму частоту.
    const overview = await analytics({ year: 2020 });
    expect(overview.body.sampleSize).toBe(4);
    expect(overview.body.skills[0]).toMatchObject({ key: 'javascript', share: 0.75 });
  });

  it('підхоплює нові професію, технології та рік одразу після імпорту', async () => {
    await prisma.profession.create({ data: { key: 'data', name: 'Data' } });
    await prisma.skill.createMany({
      data: ['a', 'b', 'c', 'd'].map((key) => ({ key: `new-${key}`, name: `New ${key}` })),
    });
    const add = (publishedAt: string, skills: string[]) =>
      importVacancies(prisma, {
        vacancies: vacancies(1, { profession: 'data', publishedAt, skills }),
      });
    await add('2024-01-01', ['new-d', 'new-c', 'new-b', 'new-a']);
    await add('2025-01-01', ['new-d', 'new-c']);

    const response = await trends({ profession: 'data' });
    expect(response.body.skills.map(({ key }: { key: string }) => key)).toEqual([
      'new-c',
      'new-d',
      'new-a',
    ]);
    expect(response.body.years.map(({ year }: { year: number }) => year)).toEqual([2024, 2025]);
  });

  it('порожня вибірка та вакансії лише без дати не є помилкою', async () => {
    expect((await trends()).body).toMatchObject({ sampleSize: 0, period: null, skills: [], years: [] });
    await importVacancies(prisma, { vacancies: vacancies(1, { publishedAt: null }) });
    expect((await trends()).body).toMatchObject({ sampleSize: 0, undatedCount: 1, sources: [], years: [] });
  });

  it('відхиляє понад чотири навички, невідомі навичку та професію', async () => {
    expect((await trends({ skills: 'a,b,c,d,e' })).status).toBe(400);
    expect((await trends({ skills: ',' })).status).toBe(400);
    expect((await trends({ skills: 'cobol' })).body.error.code).toBe('SKILL_NOT_FOUND');
    expect((await trends({ profession: 'unknown' })).body.error.code).toBe('PROFESSION_NOT_FOUND');
  });
});

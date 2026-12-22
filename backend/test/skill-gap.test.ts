import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { selectGoal } from '../src/career/goals.js';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';
import { loadSkillGap } from '../src/skill-gap/load-skill-gap.js';
import { accessCookie, jwtSecret } from './access.js';

const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);
const app = createApp({ prisma, appOrigin: 'http://localhost:5173', jwtSecret });
let userId: number;

const newUser = async (email: string) =>
  (await createUser(prisma, { email, password: 'correct horse' }, 'USER'))!.id;

async function addAttempt(key: string, level: number | null, owner = userId) {
  const topic = await prisma.topic.findUniqueOrThrow({ where: { key } });
  await prisma.testAttempt.create({
    data: {
      userId: owner,
      topicId: topic.id,
      status: level === null ? 'ABORTED' : 'COMPLETED',
      level,
      finishedAt: new Date(),
      items: [],
    },
  });
}

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  await importContent(prisma, content);
  await prisma.professionProfile.updateMany({
    data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
  });
  // html: 1 тема, w = 0.4; javascript: 2 теми, w = 0.3 кожна.
  for (const [key, weight] of [
    ['html', 0.4],
    ['javascript', 0.6],
  ] as const) {
    await prisma.profileSkill.updateMany({ where: { skill: { key } }, data: { weight } });
  }
  userId = await newUser('user@example.com');
});

afterAll(() => prisma.$disconnect());

describe('loadSkillGap', () => {
  it('без цілі повертає null', async () => {
    expect(await loadSkillGap(prisma, userId)).toBeNull();
  });

  it('рахує показники за останніми завершеними спробами користувача', async () => {
    await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });
    await addAttempt('html-basics', 4);
    await addAttempt('html-basics', 2);
    await addAttempt('html-basics', null);
    await addAttempt('js-basics', 0);
    await addAttempt('js-dom', 5, await newUser('other@example.com'));

    const result = (await loadSkillGap(prisma, userId))!;
    expect(result).toMatchObject({ profession: { key: 'frontend' }, level: 'JUNIOR' });
    const byKey = new Map(result.topics.map((topic) => [topic.key, topic]));
    expect(byKey.size).toBe(3);
    expect(byKey.get('html-basics')).toMatchObject({
      name: 'Основи HTML',
      skill: 'HTML',
      requiredLevel: 4,
      confirmedLevel: 2,
      gap: 2,
      priority: 0.2,
    });
    expect(byKey.get('js-basics')).toMatchObject({ confirmedLevel: 0, gap: 4, priority: 0.6 });
    expect(byKey.get('js-dom')).toMatchObject({ confirmedLevel: null, gap: null, priority: 0.6 });
    expect(result.coverage).toBeCloseTo(0.7);
    expect(result.confirmedMatch).toBeCloseTo(0.2);
  });
});

describe('GET /api/career/skill-gap', () => {
  const get = async (owner: number) =>
    request(app)
      .get('/api/career/skill-gap')
      .set('Cookie', await accessCookie(owner));

  it('доступний лише після входу', async () => {
    expect((await request(app).get('/api/career/skill-gap')).status).toBe(401);
  });

  it('віддає теми за спаданням пріоритету без внутрішніх полів', async () => {
    await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });
    await addAttempt('html-basics', 4);
    await addAttempt('js-basics', 3);

    const response = await get(userId);
    expect(response.headers['cache-control']).toBe('no-store');
    const { skillGap } = response.body;
    expect(Object.keys(skillGap).sort()).toEqual([
      'confirmedMatch',
      'coverage',
      'level',
      'profession',
      'sample',
      'skills',
      'topics',
    ]);
    expect(skillGap.topics.map((topic: { key: string }) => topic.key)).toEqual([
      'js-dom',
      'js-basics',
      'html-basics',
    ]);
    expect(skillGap.topics[0]).toEqual({
      key: 'js-dom',
      name: 'DOM',
      skill: 'JavaScript',
      skillKey: 'javascript',
      requiredLevel: 3,
      confirmedLevel: null,
      gap: null,
      priority: 0.6,
      potential: 0.3,
    });
  });

  it('віддає зафіксовані в профілі частоти й вибірку, а не поточні вакансії', async () => {
    await prisma.professionProfile.updateMany({
      data: {
        sampleSize: 40,
        sampleSources: ['djinni'],
        sampleFrom: new Date('2020-01-15'),
        sampleTo: new Date('2023-09-01'),
      },
    });
    for (const [key, marketShare] of [
      ['html', 0.8],
      ['javascript', 0.55],
    ] as const) {
      await prisma.profileSkill.updateMany({
        where: { skill: { key } },
        data: { marketShare },
      });
    }
    await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });

    const { skillGap } = (await get(userId)).body;
    expect(skillGap.sample).toEqual({
      size: 40,
      minSize: 30,
      sources: ['djinni'],
      period: { from: '2020-01', to: '2023-09' },
    });
    expect(skillGap.skills).toEqual([
      { key: 'html', name: 'HTML', marketShare: 0.8 },
      { key: 'javascript', name: 'JavaScript', marketShare: 0.55 },
    ]);
  });

  it('невідому частоту не видає за нульову й упорядковує такі навички за вагою', async () => {
    await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });
    const { skillGap } = (await get(userId)).body;
    expect(skillGap.sample).toMatchObject({ size: 0, period: null });
    expect(skillGap.skills).toEqual([
      { key: 'javascript', name: 'JavaScript', marketShare: null },
      { key: 'html', name: 'HTML', marketShare: null },
    ]);
  });

  it('кожен користувач бачить лише власний результат', async () => {
    await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });
    await addAttempt('html-basics', 4);
    const other = await newUser('other@example.com');
    expect((await get(other)).body).toEqual({ skillGap: null });

    await selectGoal(prisma, other, { profession: 'frontend', level: 'JUNIOR' });
    expect((await get(other)).body.skillGap).toMatchObject({ coverage: 0, confirmedMatch: 0 });
  });
});

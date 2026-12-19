import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createSession } from '../src/auth/sessions.js';
import { createUser } from '../src/auth/users.js';
import { selectGoal } from '../src/career/goals.js';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';
import { loadSkillGap } from '../src/skill-gap/load-skill-gap.js';

const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);
const app = createApp({ prisma, appOrigin: 'http://localhost:5173' });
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
      .set('Cookie', `sid=${await createSession(prisma, owner)}`);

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
      requiredLevel: 3,
      confirmedLevel: null,
      gap: null,
      priority: 0.6,
    });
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

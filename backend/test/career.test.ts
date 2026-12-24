import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';
import { accessCookie, jwtSecret } from './access.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);
const junior = { profession: 'frontend', level: 'JUNIOR' };
const trainee = { profession: 'frontend', level: 'TRAINEE' };

let cookie: string;

async function signIn(email: string) {
  const user = await createUser(prisma, { email, password: 'correct horse' }, 'USER');
  return await accessCookie(user!.id);
}
const get = (path: string, sid = cookie) =>
  request(app).get(`/api/career/${path}`).set('Cookie', sid);
const choose = (goal: object, sid = cookie) =>
  request(app).put('/api/career/goal').set('Cookie', sid).set('Origin', appOrigin).send(goal);

/** Публікація без перевірки банку: тут важливі лише стан і зафіксовані ваги. */
async function publish(level: 'TRAINEE' | 'JUNIOR') {
  const { id } = await prisma.professionProfile.update({
    where: { professionId_level: { professionId: 1, level } },
    data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
  });
  for (const [skill, weight] of [
    ['html', 0.6],
    ['javascript', 0.9],
  ] as const) {
    await prisma.profileSkill.updateMany({
      where: { profileId: id, skill: { key: skill } },
      data: { weight },
    });
  }
}

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  await importContent(prisma, {
    ...content,
    profiles: [content.profiles[0], { ...content.profiles[0], level: 'TRAINEE' }],
  });
  cookie = await signIn('user@example.com');
});

afterAll(() => prisma.$disconnect());

describe('кар\'єрна ціль', () => {
  it('доступна лише після входу', async () => {
    for (const response of [
      await request(app).get('/api/career/profiles'),
      await request(app).get('/api/career/goal'),
      await request(app).get('/api/career/goals/previous'),
      await request(app).put('/api/career/goal').set('Origin', appOrigin).send(junior),
    ]) {
      expect(response.status).toBe(401);
    }
  });

  it('пропонує лише Published-профілі', async () => {
    expect((await get('profiles')).body).toEqual({ profiles: [] });
    await publish('JUNIOR');
    expect((await get('profiles')).body).toEqual({
      profiles: [
        {
          profession: { key: 'frontend', name: 'Frontend' },
          level: 'JUNIOR',
          skills: ['JavaScript', 'HTML'],
          topicCount: 3,
        },
      ],
    });
  });

  it('зберігає ціль і впорядковує базові теми за вагою', async () => {
    await publish('JUNIOR');
    expect((await get('goal')).body).toEqual({ goal: null });

    const response = await choose(junior);
    expect(response.status).toBe(200);
    expect(response.body.goal).toEqual({
      profession: { key: 'frontend', name: 'Frontend' },
      level: 'JUNIOR',
      selectedAt: expect.any(String),
      topicCount: 3,
      initialTopics: [
        {
          key: 'js-basics',
          name: 'Основи JavaScript',
          skill: 'JavaScript',
          requiredLevel: 4,
          confirmedLevel: null,
        },
        {
          key: 'html-basics',
          name: 'Основи HTML',
          skill: 'HTML',
          requiredLevel: 4,
          confirmedLevel: null,
        },
      ],
    });
    expect((await get('goal')).body).toEqual(response.body);
  });

  it('архівує попередню ціль, а повторний вибір тієї самої нічого не змінює', async () => {
    await publish('JUNIOR');
    await publish('TRAINEE');
    await choose(junior);
    await choose(junior);
    expect(await prisma.roadmap.count()).toBe(1);

    expect((await choose(trainee)).body.goal.level).toBe('TRAINEE');
    await choose(junior);
    const roadmaps = await prisma.roadmap.findMany({ orderBy: { id: 'asc' } });
    expect(roadmaps.map(({ archivedAt }) => archivedAt === null)).toEqual([false, false, true]);
  });

  it('показує попередні цілі з поточним прогресом, а чужі та поточну — ні', async () => {
    await publish('JUNIOR');
    await publish('TRAINEE');
    const previous = async (sid = cookie) => (await get('goals/previous', sid)).body.goals;
    const { id: topicId } = await prisma.topic.findUniqueOrThrow({ where: { key: 'js-basics' } });
    const assess = (level: number) =>
      prisma.testAttempt.create({
        data: { userId: 1, topicId, status: 'COMPLETED', level, items: [], finishedAt: new Date() },
      });

    await choose(junior);
    expect(await previous()).toEqual([]);
    await assess(3);
    await choose(trainee);
    // Потрібен рівень 4.
    expect(await previous()).toEqual([
      {
        profession: { key: 'frontend', name: 'Frontend' },
        level: 'JUNIOR',
        selectedAt: expect.any(String),
        archivedAt: expect.any(String),
        completedAt: null,
        topicCount: 3,
        knownTopicCount: 0,
      },
    ]);
    // Рівень, підтверджений уже для іншої цілі, теж рахуємо.
    await assess(4);
    expect(await previous()).toMatchObject([{ level: 'JUNIOR', knownTopicCount: 1 }]);

    // Після повернення ціль знову поточна, а повторний вибір не дублює її в архіві.
    await choose(junior);
    expect(await previous()).toMatchObject([{ level: 'TRAINEE' }]);
    await choose(trainee);
    const last = await prisma.roadmap.findFirstOrThrow({
      where: { archivedAt: { not: null } },
      orderBy: { id: 'desc' },
    });
    expect(await previous()).toMatchObject([
      { level: 'JUNIOR', selectedAt: last.createdAt.toISOString() },
    ]);
    expect(await previous(await signIn('other@example.com'))).toEqual([]);
  });

  it('одночасні запити лишають одну поточну ціль', async () => {
    await publish('JUNIOR');
    await publish('TRAINEE');
    const responses = await Promise.all([junior, trainee, junior, trainee].map((g) => choose(g)));
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    expect(await prisma.roadmap.count({ where: { archivedAt: null } })).toBe(1);
  });

  it('БД не приймає другу поточну ціль', async () => {
    const data = { userId: 1, profileId: 1 };
    await prisma.roadmap.create({ data });
    await expect(prisma.roadmap.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('цілі різних користувачів незалежні', async () => {
    await publish('JUNIOR');
    await choose(junior);
    const other = await signIn('other@example.com');
    expect((await get('goal', other)).body).toEqual({ goal: null });
  });

  it('відхиляє Draft-профіль і некоректний запит, не змінюючи цілі', async () => {
    await publish('JUNIOR');
    await choose(junior);

    const draft = await choose(trainee);
    expect(draft.status).toBe(404);
    expect(draft.body.error.code).toBe('PROFILE_NOT_FOUND');
    expect((await choose({ profession: 'frontend', level: 'SENIOR' })).status).toBe(400);
    expect((await get('goal')).body.goal.level).toBe('JUNIOR');
  });
});

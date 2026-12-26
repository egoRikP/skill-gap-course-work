import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { selectGoal } from '../src/career/goals.js';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';
import { findRoadmap, rebuildRoadmap, type RoadmapView } from '../src/roadmap/roadmaps.js';
import { accessCookie, jwtSecret } from './access.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);
const junior = { profession: 'frontend', level: 'JUNIOR' } as const;
const trainee = { profession: 'frontend', level: 'TRAINEE' } as const;

let userId: number;
let cookie: string;

async function signIn(email: string) {
  const user = await createUser(prisma, { email, password: 'correct horse' }, 'USER');
  return { id: user!.id, cookie: await accessCookie(user!.id) };
}
const get = (sid = cookie) => request(app).get('/api/career/roadmap').set('Cookie', sid);
const generate = (sid = cookie) =>
  request(app).post('/api/career/roadmap').set('Cookie', sid).set('Origin', appOrigin);

async function assess(key: string, level: number, owner = userId) {
  const topic = await prisma.topic.findUniqueOrThrow({ where: { key } });
  await prisma.testAttempt.create({
    data: {
      userId: owner,
      topicId: topic.id,
      status: 'COMPLETED',
      level,
      finishedAt: new Date(),
      items: [],
    },
  });
}
const rebuild = () => prisma.$transaction((tx) => rebuildRoadmap(tx, userId));

const roadmapOf = (response: request.Response) => response.body.roadmap as RoadmapView;
const summary = (roadmap: RoadmapView) =>
  roadmap.steps.map(({ topic, type, status, position }) => [topic.key, type, status, position]);

// Вимоги: html-basics 4, js-basics 4, js-dom 3; js-dom залежить від обох базових тем.
// js-dom має найменший ID, тому за рівного пріоритету двох діагностик іде першою.
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  await importContent(prisma, {
    ...content,
    profiles: [content.profiles[0], { ...content.profiles[0], level: 'TRAINEE' }],
  });
  await prisma.professionProfile.updateMany({
    data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
  });
  for (const [key, weight] of [
    ['html', 0.4],
    ['javascript', 0.6],
  ] as const) {
    await prisma.profileSkill.updateMany({ where: { skill: { key } }, data: { weight } });
  }
  ({ id: userId, cookie } = await signIn('user@example.com'));
  await selectGoal(prisma, userId, junior);
});

afterAll(() => prisma.$disconnect());

describe('формування Roadmap', () => {
  it('зміна цілі під час читання не змішує два плани', async () => {
    await assess('html-basics', 2);
    await generate();
    let isChanged = false;
    // Між першим і наступними запитами читання ціль змінює інша вкладка.
    const interrupted = prisma.$extends({
      query: {
        roadmap: {
          async findFirst({ args, query }) {
            const result = await query(args);
            if (!isChanged) {
              isChanged = true;
              await selectGoal(prisma, userId, trainee);
            }
            return result;
          },
        },
      },
    });
    const roadmap = await findRoadmap(interrupted as unknown as typeof prisma, userId);
    expect(roadmap).toMatchObject({ level: 'JUNIOR', status: 'ACTIVE' });
    expect(roadmap!.steps).toHaveLength(3);
    expect(roadmapOf(await get())).toMatchObject({ level: 'TRAINEE', status: 'NOT_GENERATED' });
  });

  it('доступне лише після входу', async () => {
    expect((await get('access_token=x')).status).toBe(401);
    expect((await generate('access_token=x')).status).toBe(401);
  });

  it('зіпсоване кодування адреси — помилка клієнта', async () => {
    const response = await request(app).get('/api/career/roadmap/topics/%XX').set('Cookie', cookie);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('BAD_REQUEST');
  });

  it('без цілі плану немає', async () => {
    const other = await signIn('other@example.com');
    expect((await get(other.cookie)).body).toEqual({ roadmap: null });
    const response = await generate(other.cookie);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('GOAL_REQUIRED');
  });

  it('потребує оціненої теми початкової діагностики', async () => {
    // js-dom не є базовою темою.
    await assess('js-dom', 1);
    expect(roadmapOf(await get())).toMatchObject({
      status: 'NOT_GENERATED',
      canGenerate: false,
      steps: [],
    });
    const response = await generate();
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DIAGNOSTICS_REQUIRED');

    await assess('html-basics', 0);
    expect(roadmapOf(await get())).toMatchObject({ status: 'NOT_GENERATED', canGenerate: true });
  });

  it('зберігає кроки в порядку ALG-04 і віддає їх після нового входу', async () => {
    await assess('html-basics', 2);
    await assess('js-dom', 0);
    const response = await generate();
    expect(response.status).toBe(200);
    const roadmap = roadmapOf(response);
    expect(roadmap).toMatchObject({
      profession: { key: 'frontend' },
      level: 'JUNIOR',
      status: 'ACTIVE',
      completedAt: null,
    });
    // P: js-dom 0.6, html 0.4 · 2/4 = 0.2, але html успадковує 0.6.
    expect(summary(roadmap)).toEqual([
      ['js-basics', 'DIAGNOSTIC', 'PENDING', 1],
      ['html-basics', 'LEARNING', 'PENDING', 2],
      ['js-dom', 'LEARNING', 'PENDING', 3],
    ]);
    expect(roadmap.steps[1]).toEqual({
      topic: { key: 'html-basics', name: 'Основи HTML', skill: 'HTML' },
      type: 'LEARNING',
      status: 'PENDING',
      targetLevel: 4,
      confirmedLevel: 2,
      signal: null,
      deferredBy: null,
      prerequisites: [],
      priority: 0.6,
      position: 2,
      completedAt: null,
    });
    expect(roadmap.steps[2]!.prerequisites).toEqual(['Основи JavaScript', 'Основи HTML']);
    const newSession = await accessCookie(userId);
    expect(roadmapOf(await get(newSession))).toEqual(roadmap);
  });

  it('для вже виконаних вимог кроків не створює', async () => {
    await assess('html-basics', 5);
    expect(summary(roadmapOf(await generate())).map(([key]) => key)).toEqual([
      'js-dom',
      'js-basics',
    ]);
  });

  it('одночасні й повторні запити не дублюють кроків', async () => {
    await assess('html-basics', 2);
    const responses = await Promise.all([generate(), generate(), generate()]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    const { generatedAt } = roadmapOf(await get());
    await generate();
    expect(roadmapOf(await get()).generatedAt).toBe(generatedAt);
    expect(await prisma.roadmapStep.count()).toBe(3);
    expect(await prisma.roadmap.count()).toBe(1);
  });
});

describe('перебудова Roadmap', () => {
  it('нічого не робить, доки план не сформовано', async () => {
    await assess('html-basics', 2);
    await rebuild();
    expect(await prisma.roadmapStep.count()).toBe(0);
    expect(roadmapOf(await get()).status).toBe('NOT_GENERATED');
  });

  it('діагностика нижче вимоги стає навчанням, а виконана вимога завершує крок', async () => {
    await assess('html-basics', 2);
    await generate();

    await assess('js-basics', 1);
    await assess('html-basics', 4);
    await rebuild();
    expect(summary(roadmapOf(await get()))).toEqual([
      ['js-dom', 'DIAGNOSTIC', 'PENDING', 1],
      ['js-basics', 'LEARNING', 'PENDING', 2],
      ['html-basics', 'LEARNING', 'COMPLETED', null],
    ]);
  });

  it('серед передумов навчання лишаються тільки незавершені', async () => {
    await assess('html-basics', 2);
    await assess('js-dom', 0);
    await generate();
    await assess('html-basics', 4);
    await rebuild();
    const { steps } = roadmapOf(await get());
    expect(steps.map(({ topic, prerequisites }) => [topic.key, prerequisites])).toEqual([
      ['js-basics', []],
      ['js-dom', ['Основи JavaScript']],
      ['html-basics', []],
    ]);
  });

  it('повторна перебудова зберігає дату завершеного кроку', async () => {
    await assess('html-basics', 2);
    await generate();
    await assess('html-basics', 4);
    await rebuild();
    const before = await prisma.roadmapStep.findMany({ orderBy: { id: 'asc' } });
    await rebuild();
    expect(await prisma.roadmapStep.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
  });

  it('падіння рівня знову відкриває той самий крок', async () => {
    await assess('html-basics', 2);
    await generate();
    await assess('html-basics', 4);
    await rebuild();
    await assess('html-basics', 3);
    await rebuild();
    const roadmap = roadmapOf(await get());
    expect(roadmap.steps.filter(({ topic }) => topic.key === 'html-basics')).toEqual([
      expect.objectContaining({ type: 'LEARNING', status: 'PENDING', completedAt: null }),
    ]);
  });

  it('падіння рівня теми, що була освоєна від початку, додає крок', async () => {
    await assess('html-basics', 4);
    await generate();
    await assess('html-basics', 1);
    await rebuild();
    expect(summary(roadmapOf(await get()))).toContainEqual([
      'html-basics',
      'LEARNING',
      'PENDING',
      expect.any(Number),
    ]);
  });

  it('завершений план лишається поточним і повертається в роботу після падіння рівня', async () => {
    await assess('html-basics', 2);
    await generate();
    for (const key of ['html-basics', 'js-basics', 'js-dom']) await assess(key, 4);
    await rebuild();
    const completed = roadmapOf(await get());
    expect(completed.status).toBe('COMPLETED');
    expect(completed.completedAt).not.toBeNull();
    expect(completed.steps.every(({ status }) => status === 'COMPLETED')).toBe(true);

    await assess('js-dom', 2);
    await rebuild();
    const reopened = roadmapOf(await get());
    expect(reopened).toMatchObject({ status: 'ACTIVE', completedAt: null });
    expect(reopened.steps[0]).toMatchObject({ topic: { key: 'js-dom' }, position: 1 });
  });
});

describe('зміна цілі', () => {
  it('архівує план без змін, а для нової цілі враховує відомі рівні', async () => {
    await assess('html-basics', 2);
    await generate();
    const archived = await prisma.roadmapStep.findMany({ orderBy: { id: 'asc' } });

    await selectGoal(prisma, userId, trainee);
    expect(roadmapOf(await get())).toMatchObject({
      level: 'TRAINEE',
      status: 'NOT_GENERATED',
      canGenerate: true,
      steps: [],
    });
    await assess('html-basics', 4);
    expect(summary(roadmapOf(await generate())).map(([key]) => key)).toEqual([
      'js-dom',
      'js-basics',
    ]);
    expect(
      await prisma.roadmapStep.findMany({
        where: { roadmapId: archived[0]!.roadmapId },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(archived);
  });

  it('плани користувачів незалежні', async () => {
    const other = await signIn('other@example.com');
    await selectGoal(prisma, other.id, junior);
    await assess('html-basics', 2);
    await generate();
    expect(roadmapOf(await get(other.cookie))).toMatchObject({ canGenerate: false, steps: [] });
  });
});

describe('навчальна тема', () => {
  const getTopic = async (key: string, sid = cookie) =>
    request(app).get(`/api/career/roadmap/topics/${key}`).set('Cookie', sid);

  it('доступна лише після входу', async () => {
    expect((await getTopic('html-basics', 'access_token=x')).status).toBe(401);
  });

  it('віддає рівні та матеріали: спершу статті, далі посилання', async () => {
    await assess('html-basics', 2);
    await generate();
    const before = roadmapOf(await get());
    const { body } = await getTopic('html-basics');
    expect(body.topic).toEqual({
      key: 'html-basics',
      name: 'Основи HTML',
      skill: 'HTML',
      step: { type: 'LEARNING', status: 'PENDING', signal: null, deferredBy: null },
      requiredLevel: 4,
      confirmedLevel: 2,
      materials: [
        expect.objectContaining({
          key: 'html-basics-article',
          type: 'ARTICLE',
          body: expect.any(String),
          url: 'https://example.com/html',
        }),
        expect.objectContaining({
          key: 'html-basics-link',
          type: 'LINK',
          body: null,
          url: 'https://example.com/reference',
        }),
      ],
    });
    // Перегляд матеріалів нічого не змінює.
    expect(roadmapOf(await get())).toEqual(before);
  });

  it('завершений крок лишає матеріали доступними', async () => {
    await assess('html-basics', 2);
    await generate();
    await assess('html-basics', 4);
    await rebuild();
    expect((await getTopic('html-basics')).body.topic.step.status).toBe('COMPLETED');
  });

  it('недоступна поза поточною Roadmap користувача', async () => {
    await assess('html-basics', 2);
    expect((await getTopic('html-basics')).body).toEqual({ topic: null });
    await generate();
    expect((await getTopic('unknown')).body).toEqual({ topic: null });
    const other = await signIn('other@example.com');
    expect((await getTopic('html-basics', other.cookie)).body).toEqual({ topic: null });
    // Після зміни цілі крок лишається тільки в архівованому плані.
    await selectGoal(prisma, userId, trainee);
    expect((await getTopic('html-basics')).body).toEqual({ topic: null });
  });
});

describe('обмеження БД', () => {
  const create = async (data: object = {}) => {
    const { id: roadmapId } = await prisma.roadmap.findFirstOrThrow({ where: { userId } });
    return prisma.roadmapStep.create({
      data: {
        roadmapId,
        topicId: 1,
        type: 'LEARNING',
        targetLevel: 3,
        priority: 0.5,
        position: 1,
        ...data,
      },
    });
  };

  it('не приймає другий крок тієї самої теми', async () => {
    await create();
    await expect(create({ position: 2 })).rejects.toMatchObject({ code: 'P2002' });
  });

  it.each([
    ['рівень 6', { targetLevel: 6 }],
    ['незавершений без місця', { position: null }],
    ['завершений без дати', { status: 'COMPLETED', position: null }],
    ['завершений із місцем', { status: 'COMPLETED', completedAt: new Date() }],
  ])('не приймає крок: %s', async (_name, data) => {
    await expect(create(data)).rejects.toThrow(/roadmap_steps_/);
  });

  it('несформований план не може бути завершеним', async () => {
    await expect(prisma.roadmap.updateMany({ data: { completedAt: new Date() } })).rejects.toThrow(
      /roadmaps_completed_at_check/,
    );
  });
});

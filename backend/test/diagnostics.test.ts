import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { selectGoal, type CareerGoal } from '../src/career/goals.js';
import { prisma } from '../src/db.js';
import type { AttemptItem, AttemptView } from '../src/diagnostics/attempts.js';
import { loadConfirmedLevels } from '../src/diagnostics/confirmed-levels.js';
import { importContent } from '../src/import/import-content.js';
import type { RoadmapView } from '../src/roadmap/roadmaps.js';
import { accessCookie, jwtSecret } from './access.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);

/** Чотири діагностичні питання на складність: правильна відповідь завжди a. */
const bank = (topic: string) =>
  [1, 2, 3, 4, 5].flatMap((difficulty) =>
    [1, 2, 3, 4].map((n) => ({
      key: `${topic}-d${difficulty}-${n}`,
      topic,
      purpose: 'DIAGNOSTIC',
      format: 'SINGLE',
      difficulty,
      prompt: `${topic} ${difficulty}.${n}`,
      options: [
        { key: 'a', text: 'Так' },
        { key: 'b', text: 'Ні' },
      ],
      correct: ['a'],
      explanation: 'Секретне пояснення',
      source: 'https://example.com/',
      active: true,
    })),
  );

let userId: number;
let cookie: string;

async function signIn(email: string) {
  const user = await createUser(prisma, { email, password: 'correct horse' }, 'USER');
  return { id: user!.id, cookie: await accessCookie(user!.id) };
}
const post = (path: string, body: object = {}, sid = cookie) =>
  request(app)
    .post(`/api/diagnostics/attempts${path}`)
    .set('Cookie', sid)
    .set('Origin', appOrigin)
    .send(body);
const getActive = (sid = cookie) =>
  request(app).get('/api/diagnostics/attempts/active').set('Cookie', sid);

async function start(topic = 'html-basics'): Promise<AttemptView> {
  const response = await post('', { topic });
  expect(response.status).toBe(200);
  return response.body.attempt;
}

/** Відповідає за записом «+» / «-» і повертає останній стан спроби. */
async function play(marks: string, attempt: AttemptView) {
  for (const mark of marks) {
    const response = await post(`/${attempt.id}/answers`, {
      questionId: attempt.question!.id,
      selected: mark === '+' ? ['a'] : [],
    });
    expect(response.status).toBe(200);
    attempt = response.body.attempt;
  }
  return attempt;
}
const topicId = async (key: string) =>
  (await prisma.topic.findUniqueOrThrow({ where: { key } })).id;
const itemsOf = async (id: number) =>
  (await prisma.testAttempt.findUniqueOrThrow({ where: { id } })).items as unknown as AttemptItem[];

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  await importContent(prisma, {
    ...content,
    questions: [
      ...content.questions.filter((q: { purpose: string }) => q.purpose === 'PRACTICE'),
      ...bank('html-basics'),
      ...bank('js-basics'),
    ],
  });
  await prisma.professionProfile.updateMany({
    data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
  });
  await prisma.profileSkill.updateMany({ data: { weight: 0.5 } });
  ({ id: userId, cookie } = await signIn('user@example.com'));
  await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });
});

afterAll(() => prisma.$disconnect());

describe('діагностична спроба', () => {
  it('доступна лише після входу', async () => {
    expect((await request(app).get('/api/diagnostics/attempts/active')).status).toBe(401);
    expect((await post('', { topic: 'html-basics' }, 'access_token=x')).status).toBe(401);
  });

  it('показує вимогу лише поточної цілі', async () => {
    expect((await start()).requiredLevel).toBe(4);
    const attempt = await start();
    await prisma.roadmap.updateMany({ data: { archivedAt: new Date() } });
    expect((await post(`/${attempt.id}/abort`)).body.attempt.requiredLevel).toBeNull();
  });

  it('починається зі складності 2 і не передає клієнту ключів', async () => {
    const response = await post('', { topic: 'html-basics' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.attempt).toEqual({
      id: expect.any(Number),
      topic: { key: 'html-basics', name: 'Основи HTML' },
      requiredLevel: 4,
      status: 'ACTIVE',
      answeredCount: 0,
      question: {
        id: expect.any(Number),
        format: 'SINGLE',
        prompt: 'html-basics 2.1',
        options: [
          { key: 'a', text: 'Так' },
          { key: 'b', text: 'Ні' },
        ],
      },
      level: null,
      previousLevel: null,
    });

    const next = await play('-', response.body.attempt);
    expect(Object.keys(next).sort()).toEqual([
      'answeredCount',
      'id',
      'level',
      'previousLevel',
      'question',
      'requiredLevel',
      'status',
      'topic',
    ]);
    expect(Object.keys(next.question!).sort()).toEqual(['format', 'id', 'options', 'prompt']);
  });

  it.each([
    ['----', 0],
    ['--++', 1],
    ['++----', 2],
    ['++--++', 3],
    ['++++--', 4],
    ['++++++', 5],
    ['+-++-++-+', 5],
  ])('відповіді %s підтверджують рівень %i', async (marks, level) => {
    const attempt = await play(marks, await start());
    expect(attempt).toMatchObject({
      status: 'COMPLETED',
      level,
      question: null,
      answeredCount: marks.length,
    });
    expect((await getActive()).body).toEqual({ attempt: null });
    expect(await loadConfirmedLevels(prisma, userId)).toEqual(
      new Map([[await topicId('html-basics'), level]]),
    );
  });

  it('зберігає питання й відповіді без повторів', async () => {
    const attempt = await play('+-++++', await start());
    const items = await itemsOf(attempt.id);
    expect(new Set(items.map((item) => item.questionId)).size).toBe(items.length);
    expect(items[1]).toMatchObject({
      difficulty: 2,
      prompt: 'html-basics 2.2',
      correct: ['a'],
      selected: [],
      isCorrect: false,
    });
  });

  it('продовжується після перезавантаження сторінки', async () => {
    const attempt = await play('+', await start());
    expect((await getActive()).body.attempt).toEqual(attempt);
    expect(await start()).toEqual(attempt);
  });

  it('показує підтверджений рівень у цілі, зокрема 0', async () => {
    await play('----', await start());
    const { body } = await request(app).get('/api/career/goal').set('Cookie', cookie);
    expect(
      body.goal.initialTopics.map((t: CareerGoal['initialTopics'][number]) => [
        t.key,
        t.confirmedLevel,
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['html-basics', 0],
        ['js-basics', null],
      ]),
    );
  });
});

// Вимоги: html-basics 4, js-basics 4, js-dom 3.
describe('оновлення Roadmap після діагностики', () => {
  const roadmap = async (): Promise<RoadmapView> =>
    (await request(app).get('/api/career/roadmap').set('Cookie', cookie)).body.roadmap;
  const generate = async () => {
    const response = await request(app)
      .post('/api/career/roadmap')
      .set('Cookie', cookie)
      .set('Origin', appOrigin);
    expect(response.status).toBe(200);
  };
  const stepOf = async (key: string) =>
    (await roadmap()).steps.find(({ topic }) => topic.key === key);

  it('діагностика сама не формує план', async () => {
    await play('----', await start());
    expect(await roadmap()).toMatchObject({ status: 'NOT_GENERATED', steps: [] });
  });

  it('первинна діагностика теми змінює її крок', async () => {
    await play('--++', await start());
    await generate();
    expect(await stepOf('js-basics')).toMatchObject({ type: 'DIAGNOSTIC', confirmedLevel: null });
    await play('----', await start('js-basics'));
    expect(await stepOf('js-basics')).toMatchObject({
      type: 'LEARNING',
      status: 'PENDING',
      confirmedLevel: 0,
    });
  });

  it('retest завершує крок, а падіння рівня повертає його', async () => {
    await play('--++', await start());
    await generate();
    expect(await stepOf('html-basics')).toMatchObject({ type: 'LEARNING', status: 'PENDING' });

    await play('++++++', await start());
    expect(await stepOf('html-basics')).toMatchObject({ status: 'COMPLETED', confirmedLevel: 5 });

    await play('--++', await start());
    expect(await stepOf('html-basics')).toMatchObject({
      status: 'PENDING',
      confirmedLevel: 1,
      completedAt: null,
    });
    expect(await prisma.roadmapStep.count()).toBe(3);
  });

  it('незавершена й перервана спроби план не змінюють', async () => {
    await play('--++', await start());
    await generate();
    const before = await roadmap();
    const retest = await play('+++', await start());
    expect(await roadmap()).toEqual(before);
    await post(`/${retest.id}/abort`);
    expect(await roadmap()).toEqual(before);
  });

  it('якщо план не вдалося оновити, результат теж не зберігається', async () => {
    await play('--++', await start());
    await generate();
    const before = await roadmap();
    const retest = await play('+++++', await start());
    await prisma.$executeRaw`
      ALTER TABLE roadmap_steps ADD CONSTRAINT test_failure CHECK (false) NOT VALID`;
    try {
      const response = await post(`/${retest.id}/answers`, {
        questionId: retest.question!.id,
        selected: ['a'],
      });
      expect(response.status).toBe(500);
    } finally {
      await prisma.$executeRaw`ALTER TABLE roadmap_steps DROP CONSTRAINT test_failure`;
    }
    expect(await roadmap()).toEqual(before);
    expect((await getActive()).body.attempt).toMatchObject({ id: retest.id, answeredCount: 5 });

    // Ту саму відповідь можна надіслати ще раз.
    expect(await play('+', retest)).toMatchObject({ status: 'COMPLETED', level: 5 });
    expect(await stepOf('html-basics')).toMatchObject({ status: 'COMPLETED' });
  });
});

describe('переривання й повторна діагностика', () => {
  it('перервана спроба не змінює підтвердженого рівня', async () => {
    await play('++--++', await start());
    const retest = await play('---', await start());
    const aborted = await post(`/${retest.id}/abort`);
    expect(aborted.body.attempt).toMatchObject({ status: 'ABORTED', level: null, question: null });
    expect([...(await loadConfirmedLevels(prisma, userId)).values()]).toEqual([3]);
  });

  it('новий результат замінює рівень, а історія зберігається', async () => {
    expect((await play('++++++', await start())).previousLevel).toBeNull();
    // Рівень, який може змінитися, видно ще до результату.
    const repeated = await start();
    expect(repeated).toMatchObject({ level: null, previousLevel: 5 });
    expect((await getActive()).body.attempt).toEqual(repeated);
    const answered = await play('-', repeated);
    expect(answered.previousLevel).toBe(5);
    expect(await play('-++', answered)).toMatchObject({ level: 1, previousLevel: 5 });
    expect([...(await loadConfirmedLevels(prisma, userId)).values()]).toEqual([1]);
    const history = await prisma.testAttempt.findMany({ orderBy: { id: 'asc' } });
    expect(history.map(({ level }) => level)).toEqual([5, 1]);
  });

  it('перезапуск перериває спробу й починає нову з небачених питань', async () => {
    const first = await play('+', await start());
    const { attempt } = (await post(`/${first.id}/restart`)).body;
    expect(attempt).toMatchObject({ status: 'ACTIVE', answeredCount: 0 });
    expect(attempt.id).not.toBe(first.id);
    // Питання 2.1 і 2.2 уже показано, тож далі 2.3, 2.4 і лише потім знайомі.
    expect(attempt.question!.prompt).toBe('html-basics 2.3');
    const second = await play('+', attempt);
    expect(second.question!.prompt).toBe('html-basics 2.4');
    const third = await play('-', second);
    expect(third.question!.prompt).toBe('html-basics 2.1');
    expect((await prisma.testAttempt.findUniqueOrThrow({ where: { id: first.id } })).status).toBe(
      'ABORTED',
    );
  });

  it('завершену спробу не можна змінити', async () => {
    const started = await start();
    await play('----', started);
    for (const response of [
      await post(`/${started.id}/answers`, { questionId: started.question!.id, selected: ['a'] }),
      await post(`/${started.id}/abort`),
      await post(`/${started.id}/restart`),
    ]) {
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('ATTEMPT_FINISHED');
    }
    expect([...(await loadConfirmedLevels(prisma, userId)).values()]).toEqual([0]);
  });
});

describe('обмеження', () => {
  it('не дає почати другу тему, доки є активна спроба', async () => {
    await start();
    const response = await post('', { topic: 'js-basics' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ACTIVE_ATTEMPT_EXISTS');
  });

  it('одночасний старт створює одну спробу', async () => {
    const responses = await Promise.all([1, 2, 3].map(() => post('', { topic: 'html-basics' })));
    expect(new Set(responses.map(({ body }) => body.attempt.id)).size).toBe(1);
    expect(await prisma.testAttempt.count()).toBe(1);
  });

  it('двічі надіслана відповідь зараховується один раз', async () => {
    const { id, question } = await start();
    const answer = { questionId: question!.id, selected: ['a'] };
    const responses = await Promise.all([1, 2].map(() => post(`/${id}/answers`, answer)));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await getActive()).body.attempt.answeredCount).toBe(1);
  });

  it('чужа спроба недоступна', async () => {
    const { id, question } = await start();
    const other = await signIn('other@example.com');
    expect((await getActive(other.cookie)).body).toEqual({ attempt: null });
    for (const [path, body] of [
      ['answers', { questionId: question!.id, selected: ['a'] }],
      ['abort', {}],
      ['restart', {}],
    ] as const) {
      expect((await post(`/${id}/${path}`, body, other.cookie)).status).toBe(404);
    }
    expect((await getActive()).body.attempt.answeredCount).toBe(0);
  });

  it('тема має належати поточній цілі', async () => {
    const other = await signIn('other@example.com');
    expect((await post('', { topic: 'html-basics' }, other.cookie)).body.error.code).toBe(
      'TOPIC_NOT_AVAILABLE',
    );
    expect((await post('', { topic: 'unknown' })).status).toBe(404);
  });

  it.each([
    ['невідомий варіант', ['z']],
    ['повтор варіанта', ['a', 'a']],
    ['кілька варіантів для SINGLE', ['a', 'b']],
  ])('відхиляє відповідь: %s', async (_name, selected) => {
    const { id, question } = await start();
    const response = await post(`/${id}/answers`, { questionId: question!.id, selected });
    expect(response.status).toBe(400);
    expect((await getActive()).body.attempt.answeredCount).toBe(0);
  });

  it('відхиляє некоректний ID', async () => {
    expect((await post('/abc/abort')).status).toBe(400);
    expect((await post('/99999999999/abort')).status).toBe(400);
  });
});

describe('незавершена спроба після зміни цілі', () => {
  /** Друга ціль містить лише js-basics. */
  beforeEach(async () => {
    const { professionId } = await prisma.professionProfile.findFirstOrThrow();
    await prisma.professionProfile.create({
      data: {
        professionId,
        level: 'TRAINEE',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        sampleSize: 0,
        topics: { create: { topicId: await topicId('js-basics'), requiredLevel: 2 } },
      },
    });
  });
  const switchTo = (level: 'TRAINEE' | 'JUNIOR') =>
    selectGoal(prisma, userId, { profession: 'frontend', level });

  it('з теми поза новою ціллю не показується й не блокує перевірок', async () => {
    const old = await play('+', await start('html-basics'));
    await switchTo('TRAINEE');
    expect((await getActive()).body).toEqual({ attempt: null });

    const current = await start('js-basics');
    expect((await getActive()).body.attempt.id).toBe(current.id);
    expect(await prisma.testAttempt.findUniqueOrThrow({ where: { id: old.id } })).toMatchObject({
      status: 'ABORTED',
      level: null,
    });
  });

  it('продовжується після повернення до попередньої цілі', async () => {
    const old = await play('+', await start('html-basics'));
    await switchTo('TRAINEE');
    // Невдалий старт не перериває відкладеної спроби.
    expect((await post('', { topic: 'html-basics' })).body.error.code).toBe('TOPIC_NOT_AVAILABLE');
    await switchTo('JUNIOR');
    expect((await getActive()).body.attempt).toEqual(old);
  });

  it('зі спільної теми лишається активною', async () => {
    const shared = await start('js-basics');
    await switchTo('TRAINEE');
    expect((await getActive()).body.attempt).toMatchObject({ id: shared.id, requiredLevel: 2 });
  });
});

describe('банк питань', () => {
  it('тему без питань почати не можна', async () => {
    const response = await post('', { topic: 'js-dom' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('QUESTIONS_UNAVAILABLE');
    expect(await prisma.testAttempt.count()).toBe(0);
  });

  it('нестача питань перериває спробу без рівня', async () => {
    await prisma.question.updateMany({ where: { difficulty: 4 }, data: { active: false } });
    const attempt = await play('++', await start());
    expect(attempt).toMatchObject({ status: 'ABORTED', level: null, answeredCount: 2 });
    expect((await loadConfirmedLevels(prisma, userId)).size).toBe(0);
  });

  it('зміна питання під час спроби не впливає на показане', async () => {
    const attempt = await start();
    await prisma.question.update({
      where: { id: attempt.question!.id },
      data: { prompt: 'Нове', correct: ['b'], active: false },
    });
    expect((await getActive()).body.attempt).toEqual(attempt);
    await play('+', attempt);
    expect((await itemsOf(attempt.id))[0]).toMatchObject({ isCorrect: true, correct: ['a'] });
  });
});

describe('обмеження БД', () => {
  const create = async (data: object) =>
    prisma.testAttempt.create({
      data: { userId, topicId: await topicId('html-basics'), items: [], ...data },
    });

  it('не приймає другу активну спробу', async () => {
    await create({});
    await expect(create({})).rejects.toMatchObject({ code: 'P2002' });
  });

  it.each([
    ['завершена без рівня', { status: 'COMPLETED', finishedAt: new Date() }],
    ['перервана з рівнем', { status: 'ABORTED', finishedAt: new Date(), level: 0 }],
    ['рівень поза 0–5', { status: 'COMPLETED', finishedAt: new Date(), level: 6 }],
    ['завершена без дати', { status: 'COMPLETED', level: 3 }],
  ])('не приймає стан: %s', async (_name, data) => {
    await expect(create(data)).rejects.toThrow(/test_attempts_/);
  });
});

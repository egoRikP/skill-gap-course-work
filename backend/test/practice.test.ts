import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { selectGoal } from '../src/career/goals.js';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';
import type { PracticeQuestion } from '../src/learning/practice.js';
import { generateRoadmap } from '../src/roadmap/roadmaps.js';
import { accessCookie, jwtSecret } from './access.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const content = JSON.parse(
  readFileSync(new URL('./fixtures/content.json', import.meta.url), 'utf8'),
);
const question = (key: string, changes: object = {}) => ({
  key,
  topic: 'html-basics',
  purpose: 'PRACTICE',
  format: 'SINGLE',
  difficulty: 2,
  prompt: key,
  options: ['a', 'b', 'c'].map((option) => ({ key: option, text: option })),
  correct: ['a'],
  explanation: `Пояснення ${key}`,
  source: 'https://example.com/',
  active: true,
  ...changes,
});

let userId: number;
let cookie: string;

async function signIn(email: string) {
  const user = await createUser(prisma, { email, password: 'correct horse' }, 'USER');
  return { id: user!.id, cookie: await accessCookie(user!.id) };
}
const url = (topic: string) => `/api/career/roadmap/topics/${topic}/practice`;
const get = (topic = 'html-basics', sid = cookie) =>
  request(app).get(url(topic)).set('Cookie', sid);
const post = (body: object, topic = 'html-basics', sid = cookie) =>
  request(app).post(url(topic)).set('Cookie', sid).set('Origin', appOrigin).send(body);
/** Надсилає відповіді з актуальною revision, як і сторінка одразу після завантаження. */
async function check(answers: unknown, topic?: string, sid?: string) {
  const revision = (await get(topic, sid)).body.practice?.revision ?? '';
  return post({ revision, answers }, topic, sid);
}
const questions = async () => (await get()).body.practice.questions as PracticeQuestion[];

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  await importContent(prisma, {
    ...content,
    questions: [
      question('single'),
      question('multiple', { format: 'MULTIPLE', correct: ['a', 'c'] }),
      question('skipped'),
      question('inactive', { active: false }),
      question('diagnostic', { purpose: 'DIAGNOSTIC' }),
    ],
  });
  await prisma.professionProfile.updateMany({
    data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
  });
  await prisma.profileSkill.updateMany({ data: { weight: 0.5 } });
  ({ id: userId, cookie } = await signIn('user@example.com'));
  await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });
  const { id: topicId } = await prisma.topic.findUniqueOrThrow({ where: { key: 'html-basics' } });
  await prisma.testAttempt.create({
    data: { userId, topicId, status: 'COMPLETED', level: 1, finishedAt: new Date(), items: [] },
  });
  await generateRoadmap(prisma, userId);
});

afterAll(() => prisma.$disconnect());

describe('практичний тест', () => {
  it('доступний лише після входу', async () => {
    expect((await get('html-basics', 'access_token=x')).status).toBe(401);
    expect((await check([], 'html-basics', 'access_token=x')).status).toBe(401);
  });

  it('віддає лише активні практичні питання без ключів і пояснень', async () => {
    const { body } = await get();
    expect(body.practice.topic).toEqual({ key: 'html-basics', name: 'Основи HTML' });
    expect(body.practice.questions.map((q: PracticeQuestion) => q.prompt)).toEqual([
      'single',
      'multiple',
      'skipped',
    ]);
    expect(Object.keys(body.practice.questions[0]).sort()).toEqual([
      'format',
      'id',
      'options',
      'prompt',
    ]);
  });

  it('рахує результат і пояснює відповіді', async () => {
    const [single, multiple] = await questions();
    const response = await check([
      { questionId: single!.id, selected: ['a'] },
      { questionId: multiple!.id, selected: ['a'] },
    ]);
    expect(response.status).toBe(200);
    const { result } = response.body;
    expect(result).toMatchObject({ correctCount: 1, total: 3 });
    expect(result.questions).toMatchObject([
      { prompt: 'single', selected: ['a'], isCorrect: true, explanation: 'Пояснення single' },
      { prompt: 'multiple', selected: ['a'], correct: ['a', 'c'], isCorrect: false },
      { prompt: 'skipped', selected: [], isCorrect: false },
    ]);
  });

  it('не змінює рівня, плану та історії спроб', async () => {
    const state = async () => [
      await prisma.testAttempt.findMany(),
      await prisma.roadmap.findMany(),
      await prisma.roadmapStep.findMany({ orderBy: { id: 'asc' } }),
    ];
    const before = await state();
    const answers = (await questions()).map(({ id, format }) => ({
      questionId: id,
      selected: format === 'MULTIPLE' ? ['c', 'a'] : ['a'],
    }));
    expect((await check(answers)).body.result.correctCount).toBe(3);
    expect(await state()).toEqual(before);
  });

  it.each([
    ['невідомий варіант', ['z']],
    ['повтор варіанта', ['a', 'a']],
    ['кілька варіантів для SINGLE', ['a', 'b']],
  ])('відхиляє відповідь: %s', async (_name, selected) => {
    const [single] = await questions();
    const response = await check([{ questionId: single!.id, selected }]);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_ANSWER');
  });

  it('відхиляє дві відповіді на одне питання та некоректне тіло', async () => {
    const [single] = await questions();
    const answer = { questionId: single!.id, selected: ['a'] };
    expect((await check([answer, answer])).status).toBe(400);
    expect((await check('a')).status).toBe(400);
  });

  it('не перевіряє й не розкриває питань поза практикою теми', async () => {
    const diagnostic = await prisma.question.findUniqueOrThrow({ where: { key: 'diagnostic' } });
    const response = await check([{ questionId: diagnostic.id, selected: ['a'] }]);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_ANSWER');
  });

  it.each([
    ['додали питання', [question('added')]],
    [
      'переставили варіанти',
      [
        question('single', {
          options: ['b', 'a', 'c'].map((text, i) => ({ key: 'abc'[i], text })),
          correct: ['b'],
        }),
      ],
    ],
    [
      'вимкнули одне й додали інше',
      [question('single', { active: false }), question('replacement')],
    ],
  ])('не оцінює за новою версією, якщо %s', async (_name, changed) => {
    const { revision, questions: shown } = (await get()).body.practice;
    const answers = [{ questionId: shown[0].id, selected: ['a'] }];
    await importContent(prisma, { ...content, questions: changed });
    const response = await post({ revision, answers });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PRACTICE_CHANGED');
  });

  it('виправлений ключ застосовує до вже показаних питань', async () => {
    const { revision, questions: shown } = (await get()).body.practice;
    await importContent(prisma, {
      ...content,
      questions: [question('single', { correct: ['b'] })],
    });
    const answers = [{ questionId: shown[0].id, selected: ['b'] }];
    expect((await post({ revision, answers })).body.result.correctCount).toBe(1);
  });

  it('приймає відповіді на весь великий банк', async () => {
    await importContent(prisma, {
      ...content,
      questions: Array.from({ length: 201 }, (_, i) => question(`bulk-${i}`)),
    });
    const answers = (await questions()).map(({ id }) => ({ questionId: id, selected: [] }));
    const response = await check(answers);
    expect(response.status).toBe(200);
    expect(response.body.result.total).toBe(204);
  });

  it('без питань віддає порожній перелік', async () => {
    expect((await get('js-basics')).body.practice.questions).toEqual([]);
    expect((await check([], 'js-basics')).status).toBe(409);
  });

  it('недоступний поза поточною Roadmap користувача', async () => {
    const other = await signIn('other@example.com');
    expect((await get('html-basics', other.cookie)).body).toEqual({ practice: null });
    expect((await check([], 'html-basics', other.cookie)).status).toBe(404);
    expect((await get('unknown')).body).toEqual({ practice: null });
  });
});

import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { selectGoal } from '../src/career/goals.js';
import { prisma } from '../src/db.js';
import type { AttemptView } from '../src/diagnostics/attempts.js';
import type { StartItem } from '../src/diagnostics/start-results.js';
import type { StartCheckView } from '../src/diagnostics/start-checks.js';
import { importContent } from '../src/import/import-content.js';
import type { ContentPackage } from '../src/import/schemas.js';
import type { RoadmapView } from '../src/roadmap/roadmaps.js';
import { accessCookie, jwtSecret } from './access.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const packages = ['content.json', 'content.backend-nodejs.json'].map(
  (name) =>
    JSON.parse(
      readFileSync(new URL(`../../data/${name}`, import.meta.url), 'utf8'),
    ) as ContentPackage,
);
const bank = new Map(packages.flatMap(({ questions }) => questions).map((q) => [q.prompt, q]));
const PATH = '/diagnostics/start-check';
/** Проходження — десятки запитів, тому стандартних 5 секунд може не вистачити. */
const SLOW = 30_000;

let userId: number;
let cookie: string;

async function api(method: 'get' | 'post' | 'put', path: string, body?: object, sid = cookie) {
  const call = request(app)[method](`/api${path}`).set('Origin', appOrigin).set('Cookie', sid);
  return body ? call.send(body) : call;
}
async function post(path: string, body: object = {}) {
  const response = await api('post', `${PATH}${path}`, body);
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return response.body.startCheck as StartCheckView;
}
const codeOf = async (path: string, body: object = {}) =>
  (await api('post', `${PATH}${path}`, body)).body.error?.code;
const readRoadmap = async () => (await api('get', '/career/roadmap')).body.roadmap as RoadmapView;
const stepOf = (roadmap: RoadmapView, key: string) =>
  roadmap.steps.find(({ topic }) => topic.key === key)!;

const topicOf = ({ question }: StartCheckView) => bank.get(question!.prompt)!.topic;
const answer = ({ question }: StartCheckView, isCorrect: boolean) =>
  post('/answers', {
    questionId: question!.id,
    selected: isCorrect ? bank.get(question!.prompt)!.correct : [],
  });
/** Проходить перевірку: scores — кількість правильних відповідей теми, типово 2. */
async function pass(check: StartCheckView, scores: Record<string, number> = {}) {
  const asked: string[] = [];
  while (check.question) {
    const topic = topicOf(check);
    asked.push(topic);
    const index = asked.filter((key) => key === topic).length;
    check = await answer(check, index <= (scores[topic] ?? 2));
  }
  return { check, asked };
}

beforeAll(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  for (const content of packages) await importContent(prisma, content);
  await prisma.$executeRaw`UPDATE profile_skills SET weight = expert_weight`;
  await prisma.professionProfile.updateMany({
    data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
  });
}, SLOW);

beforeEach(async () => {
  await prisma.user.deleteMany();
  const user = await createUser(
    prisma,
    { email: 'a@example.com', password: 'correct horse' },
    'USER',
  );
  userId = user!.id;
  cookie = await accessCookie(userId);
  await selectGoal(prisma, userId, { profession: 'frontend', level: 'JUNIOR' });
});

afterAll(() => prisma.$disconnect());

describe('стартова перевірка', () => {
  it('доступна лише після входу та з обраною ціллю', async () => {
    expect((await api('get', PATH, undefined, 'access_token=x')).status).toBe(401);
    expect((await api('post', PATH, { notStudied: [] }, 'access_token=x')).status).toBe(401);
    await prisma.roadmap.deleteMany();
    expect(await codeOf('', { notStudied: [] })).toBe('GOAL_REQUIRED');
    expect((await api('get', PATH)).body).toEqual({ startCheck: null });
  });

  it('не видає клієнту ключів, складності й правильності', async () => {
    const check = await answer(await post('', { notStudied: [] }), true);
    expect(Object.keys(check).sort()).toEqual([
      'answeredCount',
      'canFinish',
      'maxQuestions',
      'question',
      'status',
    ]);
    expect(Object.keys(check.question!).sort()).toEqual([
      'format',
      'id',
      'options',
      'prompt',
      'topic',
    ]);
  });

  it(
    'питає на потрібному рівні, вкладається в ліміт і одразу формує карту',
    async () => {
      const { check, asked } = await pass(await post('', { notStudied: ['typescript-basics'] }), {
        'js-async': 0,
        'css-layout': 1,
      });
      expect(check).toMatchObject({ status: 'COMPLETED', question: null, canFinish: false });
      expect(check.answeredCount).toBeLessThanOrEqual(14);
      expect(asked).not.toContain('typescript-basics');
      const stored = await prisma.startCheck.findFirstOrThrow({ where: { userId } });
      expect((stored.items as unknown as StartItem[]).map(({ difficulty }) => difficulty)).toEqual(
        asked.map((key) => (key === 'git-basics' ? 2 : 3)),
      );

      const roadmap = await readRoadmap();
      expect(roadmap).toMatchObject({
        status: 'ACTIVE',
        startCheck: { status: 'COMPLETED', checkedTopics: new Set(asked).size },
      });
      expect(roadmap.steps).toHaveLength(10);
      expect(stepOf(roadmap, 'js-async')).toMatchObject({ type: 'LEARNING', signal: 'WEAK' });
      expect(stepOf(roadmap, 'css-layout')).toMatchObject({ type: 'DIAGNOSTIC', signal: 'MIXED' });
      expect(stepOf(roadmap, 'typescript-basics')).toMatchObject({
        type: 'LEARNING',
        signal: 'NOT_STUDIED',
      });
      expect(stepOf(roadmap, 'js-basics')).toMatchObject({ confirmedLevel: null });
      // Спершу те, що треба вчити чи уточнити, далі відоме.
      const isKnown = roadmap.steps.map(({ signal }) => ['GOOD', 'DEFERRED'].includes(signal!));
      expect(isKnown.lastIndexOf(false)).toBeLessThan(isKnown.indexOf(true));
      // Відповідність цілі дає лише повна перевірка.
      const { skillGap } = (await api('get', '/career/skill-gap')).body;
      expect(skillGap).toMatchObject({ coverage: 0, confirmedMatch: 0 });
    },
    SLOW,
  );

  it(
    'завершується раніше: теми, до яких не дійшли, лишаються неоціненими',
    async () => {
      let check = await post('', { notStudied: [] });
      expect(check.canFinish).toBe(false);
      expect(await codeOf('/finish')).toBe('START_CHECK_EMPTY');
      const first = topicOf(check);
      check = await answer(await answer(check, false), false);
      expect(check.canFinish).toBe(true);
      expect(await post('/finish')).toMatchObject({ status: 'COMPLETED', answeredCount: 2 });

      const roadmap = await readRoadmap();
      expect(stepOf(roadmap, first)).toMatchObject({ signal: 'WEAK', type: 'LEARNING' });
      expect(stepOf(roadmap, 'git-basics')).toMatchObject({ signal: null, type: 'DIAGNOSTIC' });
      expect(await codeOf('/finish')).toBe('START_CHECK_FINISHED');
      expect(await codeOf('', { notStudied: [] })).toBe('START_CHECK_FINISHED');
    },
    SLOW,
  );

  it('«Не вивчав» пропускає тему, а залежні чекають на неї', async () => {
    let check = await post('', { notStudied: [] });
    const first = topicOf(check);
    check = await post('/skip', { questionId: check.question!.id });
    expect(topicOf(check)).not.toBe(first);
    expect(check).toMatchObject({ answeredCount: 0, canFinish: true });
    await post('/finish');
    const roadmap = await readRoadmap();
    const { topicId } = (await prisma.topicDependency.findFirst({
      where: { prerequisite: { key: first } },
      select: { topicId: true },
    }))!;
    const dependent = await prisma.topic.findUniqueOrThrow({ where: { id: topicId } });
    expect(stepOf(roadmap, first).signal).toBe('NOT_STUDIED');
    const waiting = stepOf(roadmap, dependent.key);
    expect(waiting).toMatchObject({ signal: 'WAITING', type: 'DIAGNOSTIC' });
    expect(waiting.prerequisites).toContain(stepOf(roadmap, first).topic.name);
    expect(waiting.position!).toBeGreaterThan(stepOf(roadmap, first).position!);
  });

  it('усі теми невивчені: карта готова без жодного питання', async () => {
    const notStudied = packages[0]!.profiles
      .find(({ level }) => level === 'JUNIOR')!
      .topics.map(({ topic }) => topic);
    expect(await post('', { notStudied })).toMatchObject({ status: 'COMPLETED', answeredCount: 0 });
    const { steps } = await readRoadmap();
    expect(steps.every(({ type }) => type === 'LEARNING')).toBe(true);
    // Навіть без рівнів спершу йдуть передумови.
    expect(steps.findIndex(({ topic }) => topic.key === 'react-basics')).toBeLessThan(
      steps.findIndex(({ topic }) => topic.key === 'react-state'),
    );
  });

  it('повторний запит не дублює відповідь, а чужу тему відхиляє', async () => {
    expect(await codeOf('', { notStudied: ['sql-basics'] })).toBe('TOPIC_NOT_AVAILABLE');
    const check = await post('', { notStudied: [] });
    // Друга вкладка бачить ту саму перевірку.
    expect(await post('', { notStudied: ['git-basics'] })).toEqual(check);
    const body = { questionId: check.question!.id, selected: [] };
    const responses = await Promise.all([1, 2].map(() => api('post', `${PATH}/answers`, body)));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const current = (await api('get', PATH)).body.startCheck as StartCheckView;
    expect(current.answeredCount).toBe(1);
    expect(await codeOf('/answers', { questionId: current.question!.id, selected: ['zzz'] })).toBe(
      'INVALID_ANSWER',
    );
  });

  it(
    'повна перевірка теми спростовує попередні висновки й перебудовує карту',
    async () => {
      await pass(await post('', { notStudied: [] }));
      const before = await readRoadmap();
      expect(stepOf(before, 'js-basics')).toMatchObject({ signal: 'DEFERRED' });
      expect(stepOf(before, 'react-state').signal).toBe('GOOD');

      // js-basics відкладено завдяки залежним темам; спростовуємо їх усі «рівнем 0».
      for (const topic of [
        'react-basics',
        'react-state',
        'js-dom',
        'js-async',
        'typescript-basics',
      ]) {
        let attempt = (await api('post', '/diagnostics/attempts', { topic })).body
          .attempt as AttemptView;
        while (attempt.question) {
          const path = `/diagnostics/attempts/${attempt.id}/answers`;
          const body = { questionId: attempt.question.id, selected: [] };
          attempt = (await api('post', path, body)).body.attempt;
        }
        expect(attempt.level).toBe(0);
      }

      const after = await readRoadmap();
      expect(stepOf(after, 'react-state')).toMatchObject({ signal: null, confirmedLevel: 0 });
      expect(stepOf(after, 'js-basics').signal).not.toBe('DEFERRED');
    },
    SLOW,
  );

  it(
    'повна перевірка починає з питання, якого в стартовій не було',
    async () => {
      await pass(await post('', { notStudied: [] }));
      const { items } = await prisma.startCheck.findFirstOrThrow({ where: { userId } });
      const used = (items as unknown as StartItem[]).map(({ questionId }) => questionId);
      // Для Git потрібен рівень 2, і повна перевірка теж починається з нього.
      const { attempt } = (await api('post', '/diagnostics/attempts', { topic: 'git-basics' }))
        .body;
      expect(used).not.toContain(attempt.question.id);
    },
    SLOW,
  );

  it(
    'працює для іншої професії, а повернення до цілі зберігає результат',
    async () => {
      const { check } = await pass(await post('', { notStudied: [] }));
      const backend = { profession: 'backend-nodejs', level: 'JUNIOR' };
      await api('put', '/career/goal', backend);
      expect((await api('get', PATH)).body).toEqual({ startCheck: null });
      const other = await pass(await post('', { notStudied: ['docker-basics'] }), {
        'sql-basics': 0,
      });
      expect(other.check.answeredCount).toBeLessThanOrEqual(14);
      expect((await readRoadmap()).steps).toHaveLength(13);

      await api('put', '/career/goal', { profession: 'frontend', level: 'JUNIOR' });
      expect((await api('get', PATH)).body.startCheck).toEqual(check);
      expect(await readRoadmap()).toMatchObject({ status: 'NOT_GENERATED', canGenerate: true });
      const generated = (await api('post', '/career/roadmap')).body.roadmap as RoadmapView;
      expect(stepOf(generated, 'react-state').signal).toBe('GOOD');
    },
    SLOW,
  );
});

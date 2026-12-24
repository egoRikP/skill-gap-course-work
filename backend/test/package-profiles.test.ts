import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listProfiles } from '../src/admin/profiles.js';
import { createApp } from '../src/app.js';
import { publishProfile } from '../src/content/publish-profile.js';
import { prisma } from '../src/db.js';
import type { AttemptView } from '../src/diagnostics/attempts.js';
import { importContent } from '../src/import/import-content.js';
import { importVacancies } from '../src/import/import-vacancies.js';
import type { ContentPackage, VacanciesPackage } from '../src/import/schemas.js';
import type { RoadmapView } from '../src/roadmap/roadmaps.js';
import { jwtSecret } from './access.js';

/**
 * Кожен пакет даних проходить увесь шлях на справжніх даних і наявних алгоритмах.
 * Кроки одного пакета йдуть один за одним, тому БД між ними не очищується.
 */
const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const readData = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../data/${name}`, import.meta.url), 'utf8'));
const main = readData('content.json') as ContentPackage;

const load = (profession: string) => ({
  profession,
  content: readData(`content.${profession}.json`) as ContentPackage,
  vacancies: (readData(`vacancies.${profession}.json`) as VacanciesPackage).vacancies,
});
const backend = load('backend-nodejs');
const dataAnalyst = load('data-analyst');
const fullStack = load('full-stack');
const aiEngineer = load('ai-ml-engineer');

/** `after` — пакети, які імпортують раніше; `shared` — базова тема, уже підтверджена в іншому напрямі. */
const packages = [
  { ...backend, after: [], shared: { profession: 'frontend', topic: 'js-basics' } },
  {
    ...dataAnalyst,
    after: [backend],
    shared: { profession: 'backend-nodejs', topic: 'sql-basics' },
  },
  { ...fullStack, after: [backend], shared: { profession: 'frontend', topic: 'js-basics' } },
  {
    ...aiEngineer,
    after: [backend, dataAnalyst],
    shared: { profession: 'data-analyst', topic: 'statistics-basics' },
  },
];
const bank = new Map(
  [main, ...packages.map(({ content }) => content)]
    .flatMap(({ questions }) => questions)
    .map((q) => [q.prompt, q]),
);

/** Кожна діагностика — десятки запитів, тому стандартних 5 секунд може не вистачити. */
const SLOW = 30_000;

let cookie = '';
async function api(method: 'get' | 'post' | 'put', path: string, body?: object) {
  const call = request(app)[method](`/api${path}`).set('Origin', appOrigin).set('Cookie', cookie);
  const response = await (body ? call.send(body) : call);
  cookie = response.get('Set-Cookie')?.[0]?.split(';')[0] ?? cookie;
  return response;
}

/** Відповідає правильно на питання не складніші за level. */
async function diagnose(topic: string, level: number) {
  const started = await api('post', '/diagnostics/attempts', { topic });
  expect(started.status, topic).toBe(200);
  let attempt = started.body.attempt as AttemptView;
  while (attempt.question) {
    const { difficulty, correct } = bank.get(attempt.question.prompt)!;
    const response = await api('post', `/diagnostics/attempts/${attempt.id}/answers`, {
      questionId: attempt.question.id,
      selected: difficulty <= level ? correct : [],
    });
    attempt = response.body.attempt;
  }
  expect(attempt, topic).toMatchObject({ status: 'COMPLETED', level });
}

const pendingOf = (roadmap: RoadmapView) =>
  roadmap.steps
    .filter(({ status }) => status === 'PENDING')
    .sort((a, b) => a.position! - b.position!);

/** Увесь стан Frontend, зокрема зафіксовані ваги; порядок сталий, щоб порівнювати лише значення. */
const frontendState = async () => ({
  topics: await prisma.topic.findMany({
    where: { key: { in: main.topics.map(({ key }) => key) } },
    include: {
      prerequisites: { orderBy: { prerequisiteId: 'asc' } },
      questions: { orderBy: { id: 'asc' } },
      materials: { orderBy: { id: 'asc' } },
    },
    orderBy: { id: 'asc' },
  }),
  profiles: await prisma.professionProfile.findMany({
    where: { profession: { key: 'frontend' } },
    include: {
      skills: { orderBy: { skillId: 'asc' } },
      topics: { orderBy: { topicId: 'asc' } },
    },
    orderBy: { id: 'asc' },
  }),
});

const publish = async (profession: string) => {
  await publishProfile(prisma, { profession, level: 'TRAINEE' });
  await publishProfile(prisma, { profession, level: 'JUNIOR' });
};

afterAll(() => prisma.$disconnect());

describe.each(packages)(
  'профілі $profession',
  ({ profession, content, vacancies, after, shared }) => {
    const junior = content.profiles.find(({ level }) => level === 'JUNIOR')!;

    beforeAll(async () => {
      cookie = '';
      await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
      await importContent(prisma, main);
      await importVacancies(prisma, readData('vacancies.json'));
      await publish('frontend');
      for (const earlier of after) {
        await importContent(prisma, earlier.content);
        await importVacancies(prisma, { vacancies: earlier.vacancies });
        await publish(earlier.profession);
      }
    }, SLOW);

    it('імпорт створює готові Draft і не змінює опублікованого Frontend', async () => {
      const before = await frontendState();
      const result = await importContent(prisma, content);
      for (const [list, counts] of Object.entries(result)) {
        const created = content[list as keyof ContentPackage]?.length ?? 0;
        expect(counts, list).toEqual({ created, updated: 0, unchanged: 0 });
      }
      expect(await frontendState()).toEqual(before);

      const drafts = (await listProfiles(prisma)).filter((p) => p.profession.key === profession);
      expect(drafts.map(({ status, issues }) => [status, issues])).toEqual([
        ['DRAFT', []],
        ['DRAFT', []],
      ]);
    });

    it('повторний імпорт нічого не змінює', async () => {
      for (const counts of Object.values(await importContent(prisma, content))) {
        expect(counts).toMatchObject({ created: 0, updated: 0 });
      }
    });

    it('вакансії не змінюють Frontend, а ваги після публікації відповідають ALG-01', async () => {
      const before = await prisma.vacancy.count({
        where: { profession: { key: 'frontend' } },
      });
      expect(await importVacancies(prisma, { vacancies })).toEqual({
        vacancies: { created: vacancies.length, updated: 0, unchanged: 0 },
      });
      expect(await prisma.vacancy.count({ where: { profession: { key: 'frontend' } } })).toBe(
        before,
      );

      for (const { level, skills } of content.profiles) {
        const sample = vacancies.filter((vacancy) => vacancy.level === level);
        const { sampleSize, weights } = await publishProfile(prisma, { profession, level });
        expect(sampleSize).toBe(sample.length);
        expect(weights).toHaveLength(skills.length);
        for (const { skill, weight } of weights) {
          const { expertWeight } = skills.find((item) => item.skill === skill)!;
          const count = sample.filter((vacancy) => vacancy.skills.includes(skill)).length;
          expect(weight, skill).toBeCloseTo(0.5 * (count / sample.length) + 0.5 * expertWeight);
        }
      }
    });

    it('початкова діагностика охоплює базові теми, а рівень спільної теми зберігається', async () => {
      const credentials = { email: 'student@example.com', password: 'correct horse' };
      expect((await api('post', '/auth/register', credentials)).status).toBe(201);
      await api('put', '/career/goal', { profession: shared.profession, level: 'JUNIOR' });
      await diagnose(shared.topic, 1);

      const { goal } = (await api('put', '/career/goal', { profession, level: 'JUNIOR' })).body;
      const initial = goal.initialTopics as { key: string; confirmedLevel: number | null }[];
      expect(new Map(initial.map((topic) => [topic.key, topic.confirmedLevel]))).toEqual(
        new Map(
          junior.topics
            .filter(({ isBase }) => isBase)
            .map(({ topic }) => [topic, topic === shared.topic ? 1 : null]),
        ),
      );
    });

    it.each(content.topics.map(({ key }) => key))(
      'тема %s: банку вистачає для кількох діагностик поспіль',
      async (topic) => {
        // Разом ці маршрути охоплюють усі п'ять складностей.
        for (const level of [5, 3, 0]) await diagnose(topic, level);
      },
      SLOW,
    );

    it(
      'Skill-Gap і Roadmap охоплюють усі теми, а навчання має матеріали й практику',
      async () => {
        const { skillGap } = (await api('get', '/career/skill-gap')).body;
        expect(skillGap.topics).toHaveLength(junior.topics.length);

        let roadmap = (await api('post', '/career/roadmap')).body.roadmap as RoadmapView;
        expect(pendingOf(roadmap)).toHaveLength(junior.topics.length);
        const learned: string[] = [];
        while (roadmap.status === 'ACTIVE') {
          const { topic, type, targetLevel } = pendingOf(roadmap)[0]!;
          if (type === 'LEARNING') {
            learned.push(topic.key);
            const path = `/career/roadmap/topics/${topic.key}`;
            expect((await api('get', path)).body.topic.materials.length, topic.key).toBeGreaterThan(
              1,
            );
            const { practice } = (await api('get', `${path}/practice`)).body;
            const answers = (practice.questions as { id: number; prompt: string }[]).map((q) => ({
              questionId: q.id,
              selected: bank.get(q.prompt)!.correct,
            }));
            const checked = await api('post', `${path}/practice`, {
              revision: practice.revision,
              answers,
            });
            expect(checked.body.result, topic.key).toMatchObject({
              correctCount: 3,
              total: 3,
            });
          }
          await diagnose(topic.key, targetLevel);
          roadmap = (await api('get', '/career/roadmap')).body.roadmap;
        }

        // Рекомендований порядок ставить передумови перед залежними темами.
        for (const { key, prerequisites } of content.topics) {
          for (const prerequisite of prerequisites.filter((item) => learned.includes(item))) {
            expect(learned.indexOf(prerequisite), `${prerequisite} → ${key}`).toBeLessThan(
              learned.indexOf(key),
            );
          }
        }
        const done = (await api('get', '/career/skill-gap')).body.skillGap;
        expect([done.coverage, done.confirmedMatch]).toEqual([1, 1]);
      },
      SLOW,
    );
  },
);

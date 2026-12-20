import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { prisma } from '../src/db.js';
import type { AttemptView } from '../src/diagnostics/attempts.js';
import type { ContentPackage, VacanciesPackage } from '../src/import/schemas.js';
import type { RoadmapView } from '../src/roadmap/roadmaps.js';
import { jwtSecret } from './access.js';

/**
 * KAN-39: увесь шлях користувача на справжніх даних і лише через API.
 * Кроки йдуть один за одним, тому БД між ними не очищується.
 * Очікувані числа рахуємо тут за формулами ALG-01 і ALG-03, а не кодом застосунку.
 */
const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const readData = (name: string) =>
  readFileSync(new URL(`../../data/${name}`, import.meta.url), 'utf8');
const contentFile = readData('content.json');
const vacanciesFile = readData('vacancies.json');
const content = JSON.parse(contentFile) as ContentPackage;
const { vacancies } = JSON.parse(vacanciesFile) as VacanciesPackage;
const bank = new Map(content.questions.map((question) => [question.prompt, question]));
const topicByKey = new Map(content.topics.map((topic) => [topic.key, topic]));

type Level = 'TRAINEE' | 'JUNIOR';
const credentials = { email: 'student@example.com', password: 'correct horse' };

/** Окремий браузер: зберігає cookie й додає Origin, як це робить сторінка. */
function browser() {
  let cookie = '';
  return async (method: 'get' | 'post' | 'put', path: string, body?: string | object) => {
    const call = request(app)[method](`/api${path}`).set('Origin', appOrigin).set('Cookie', cookie);
    if (method !== 'get') call.type('json');
    const response = await call.send(body);
    cookie = response.get('Set-Cookie')?.[0]?.split(';')[0] ?? cookie;
    return response;
  };
}

const admin = browser();
const student = browser();

/** Відповідає правильно на питання не складніші за level. */
async function diagnose(topic: string, level: number) {
  const started = await student('post', '/diagnostics/attempts', { topic });
  expect(started.status, topic).toBe(200);
  let attempt = started.body.attempt as AttemptView;
  while (attempt.question) {
    const { difficulty, correct } = bank.get(attempt.question.prompt)!;
    const response = await student('post', `/diagnostics/attempts/${attempt.id}/answers`, {
      questionId: attempt.question.id,
      selected: difficulty <= level ? correct : [],
    });
    attempt = response.body.attempt;
  }
  expect(attempt).toMatchObject({ status: 'COMPLETED', level });
}

const readRoadmap = async () =>
  (await student('get', '/career/roadmap')).body.roadmap as RoadmapView;
const pendingOf = (roadmap: RoadmapView) =>
  roadmap.steps
    .filter(({ status }) => status === 'PENDING')
    .sort((a, b) => a.position! - b.position!);

/** D і W за ALG-01. */
function expectedWeights(level: Level) {
  const sample = vacancies.filter(
    (v) => v.profession === 'frontend' && v.level === level && v.skillsProcessed,
  );
  const profile = content.profiles.find((p) => p.level === level)!;
  const weights = new Map(
    profile.skills.map(({ skill, expertWeight }) => {
      const count = sample.filter(({ skills }) => skills.includes(skill)).length;
      return [skill, 0.5 * (count / sample.length) + 0.5 * expertWeight];
    }),
  );
  return { sample, profile, weights };
}

beforeAll(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  await createUser(prisma, { ...credentials, email: 'admin@example.com' }, 'ADMIN');
});

afterAll(() => prisma.$disconnect());

describe('повний цикл на справжніх даних', () => {
  it('адміністратор імпортує дані й публікує обидва профілі', async () => {
    await admin('post', '/auth/login', { ...credentials, email: 'admin@example.com' });
    expect((await admin('post', '/admin/import/content', contentFile)).status).toBe(200);
    expect((await admin('post', '/admin/import/vacancies', vacanciesFile)).body.result).toEqual({
      vacancies: { created: vacancies.length, updated: 0, unchanged: 0 },
    });
    for (const level of ['TRAINEE', 'JUNIOR']) {
      const published = await admin('post', '/admin/profiles/publish', {
        profession: 'frontend',
        level,
      });
      expect(published.status).toBe(200);
    }
  });

  it.each(['TRAINEE', 'JUNIOR'] as const)(
    'аналітика %s збігається з частотами у файлі вакансій',
    async (level) => {
      const { body } = await browser()(
        'get',
        `/market/analytics?profession=frontend&level=${level}`,
      );
      const { sample } = expectedWeights(level);
      expect(body.sampleSize).toBe(sample.length);
      expect(body.skills.length).toBeGreaterThan(0);
      for (const { key, vacancyCount, share } of body.skills) {
        const count = sample.filter(({ skills }) => skills.includes(key)).length;
        expect(vacancyCount, key).toBe(count);
        expect(share, key).toBeCloseTo(count / sample.length);
      }
    },
  );

  it('користувач реєструється, обирає ціль і проходить початкову діагностику', async () => {
    expect((await student('post', '/auth/register', credentials)).status).toBe(201);
    const { body } = await student('put', '/career/goal', {
      profession: 'frontend',
      level: 'JUNIOR',
    });
    const initial = body.goal.initialTopics.map(({ key }: { key: string }) => key);
    expect([...initial].sort()).toEqual(['css-basics', 'html-basics', 'js-basics', 'js-dom']);

    await diagnose('html-basics', 5);
    await diagnose('css-basics', 1);
    await diagnose('js-basics', 0);
  });

  it('Skill-Gap відповідає формулам, а неоцінена тема не стає нульовою', async () => {
    const { profile, weights } = expectedWeights('JUNIOR');
    const levels = new Map([
      ['html-basics', 5],
      ['css-basics', 1],
      ['js-basics', 0],
    ]);
    const topics = profile.topics.map(({ topic, requiredLevel }) => {
      const { skill } = topicByKey.get(topic)!;
      const sameSkill = profile.topics.filter((t) => topicByKey.get(t.topic)!.skill === skill);
      const level = levels.get(topic) ?? null;
      const share = level === null ? null : Math.min(1, level / requiredLevel);
      return {
        topic,
        level,
        share,
        topicWeight: weights.get(skill)! / sameSkill.length,
        gap: level === null ? null : Math.max(0, requiredLevel - level),
        priority: weights.get(skill)! * (share === null ? 1 : 1 - share),
      };
    });
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    const total = sum(topics.map((t) => t.topicWeight));
    const assessed = topics.filter((t) => t.share !== null);

    const { skillGap } = (await student('get', '/career/skill-gap')).body;
    expect(skillGap.coverage).toBeCloseTo(sum(assessed.map((t) => t.topicWeight)) / total);
    expect(skillGap.confirmedMatch).toBeCloseTo(
      sum(assessed.map((t) => t.topicWeight * t.share!)) / total,
    );
    expect(skillGap.topics).toHaveLength(10);
    for (const { key, confirmedLevel, gap, priority } of skillGap.topics) {
      const expected = topics.find(({ topic }) => topic === key)!;
      expect([confirmedLevel, gap], key).toEqual([expected.level, expected.gap]);
      expect(priority, key).toBeCloseTo(expected.priority);
    }
  });

  it('Roadmap ставить передумови навчання перед ним і зберігається між входами', async () => {
    const created = await student('post', '/career/roadmap');
    const roadmap = created.body.roadmap as RoadmapView;
    const pending = pendingOf(roadmap);
    expect(roadmap.status).toBe('ACTIVE');
    // HTML уже виконує вимогу, тому окремого кроку не має.
    expect(pending).toHaveLength(9);
    expect(pending.map(({ position }) => position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    for (const [index, { topic, type, confirmedLevel }] of pending.entries()) {
      expect(type, topic.key).toBe(confirmedLevel === null ? 'DIAGNOSTIC' : 'LEARNING');
      if (type !== 'LEARNING') continue;
      const later = new Set(pending.slice(index + 1).map((step) => step.topic.key));
      for (const prerequisite of topicByKey.get(topic.key)!.prerequisites) {
        expect(later.has(prerequisite), `${prerequisite} → ${topic.key}`).toBe(false);
      }
    }

    await student('post', '/auth/logout');
    expect((await student('get', '/career/roadmap')).status).toBe(401);
    await student('post', '/auth/login', credentials);
    expect(await readRoadmap()).toEqual(roadmap);
  });

  it('практика не змінює рівня й плану', async () => {
    const before = await readRoadmap();
    const path = '/career/roadmap/topics/css-basics';
    expect((await student('get', path)).body.topic.materials.length).toBeGreaterThan(0);

    const { practice } = (await student('get', `${path}/practice`)).body;
    const answers = practice.questions.map(({ id, prompt }: { id: number; prompt: string }) => ({
      questionId: id,
      selected: bank.get(prompt)!.correct,
    }));
    const checked = await student('post', `${path}/practice`, {
      revision: practice.revision,
      answers,
    });
    expect(checked.body.result).toMatchObject({
      correctCount: answers.length,
      total: answers.length,
    });
    expect(await readRoadmap()).toEqual(before);
  });

  it('перервана діагностика не змінює плану', async () => {
    const before = await readRoadmap();
    const { attempt } = (await student('post', '/diagnostics/attempts', { topic: 'css-basics' }))
      .body;
    await student('post', `/diagnostics/attempts/${attempt.id}/abort`);
    expect(await readRoadmap()).toEqual(before);
  });

  it('проходження кроків за рекомендованим порядком завершує план', async () => {
    let roadmap = await readRoadmap();
    const order: string[] = [];
    while (roadmap.status === 'ACTIVE') {
      const { topic, targetLevel } = pendingOf(roadmap)[0]!;
      await diagnose(topic.key, targetLevel);
      order.push(topic.key);
      roadmap = await readRoadmap();
      const step = roadmap.steps.find((item) => item.topic.key === topic.key)!;
      expect(step.status, topic.key).toBe('COMPLETED');
    }
    expect(order).toHaveLength(9);
    expect(roadmap.status).toBe('COMPLETED');
    const { skillGap } = (await student('get', '/career/skill-gap')).body;
    expect([skillGap.coverage, skillGap.confirmedMatch]).toEqual([1, 1]);
  });

  it('падіння рівня повертає план у роботу', async () => {
    await diagnose('git-basics', 1);
    const roadmap = await readRoadmap();
    expect(roadmap.status).toBe('ACTIVE');
    expect(pendingOf(roadmap)).toMatchObject([{ type: 'LEARNING', topic: { key: 'git-basics' } }]);
  });

  it('зміна цілі архівує план і зберігає підтверджені рівні', async () => {
    const before = await prisma.roadmapStep.findMany({ orderBy: { id: 'asc' } });
    await student('put', '/career/goal', { profession: 'frontend', level: 'TRAINEE' });

    const created = await student('post', '/career/roadmap');
    // Усі вимоги Trainee, крім щойно втраченого Git, уже підтверджено.
    expect(pendingOf(created.body.roadmap)).toMatchObject([{ topic: { key: 'git-basics' } }]);

    const archived = await prisma.roadmap.findMany({ where: { archivedAt: { not: null } } });
    expect(archived).toHaveLength(1);
    const oldSteps = await prisma.roadmapStep.findMany({
      where: { roadmapId: archived[0]!.id },
      orderBy: { id: 'asc' },
    });
    expect(oldSteps).toEqual(before);
  });

  it('інший користувач починає з порожнього стану', async () => {
    const other = browser();
    await other('post', '/auth/register', { ...credentials, email: 'other@example.com' });
    expect((await other('get', '/career/goal')).body.goal).toBeNull();
    expect((await other('get', '/career/roadmap')).body.roadmap).toBeNull();
    expect((await other('get', '/diagnostics/attempts/active')).body.attempt).toBeNull();
    expect((await other('get', '/admin/profiles')).status).toBe(403);
  });
});

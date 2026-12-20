import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createSession } from '../src/auth/sessions.js';
import { createUser } from '../src/auth/users.js';
import { selectGoal } from '../src/career/goals.js';
import { prisma } from '../src/db.js';
import type { ContentPackage } from '../src/import/schemas.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin });
const pilotFile = readFileSync(new URL('../../data/content.pilot.json', import.meta.url), 'utf8');
const pilot = () => JSON.parse(pilotFile) as ContentPackage;
const target = { profession: 'frontend-pilot', level: 'TRAINEE' } as const;

let admin: string;
let user: { id: number; cookie: string };

async function signIn(email: string, role: 'USER' | 'ADMIN') {
  const { id } = (await createUser(prisma, { email, password: 'correct horse' }, role))!;
  return { id, cookie: `sid=${await createSession(prisma, id)}` };
}
const post = (path: string, cookie = admin) =>
  request(app).post(`/api/admin/${path}`).set('Cookie', cookie).set('Origin', appOrigin);
const upload = (kind: 'content' | 'vacancies', body: string, cookie = admin) =>
  post(`import/${kind}`, cookie).type('json').send(body);
const importContent = (content: ContentPackage) => upload('content', JSON.stringify(content));
const profiles = (cookie = admin) => request(app).get('/api/admin/profiles').set('Cookie', cookie);

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  ({ cookie: admin } = await signIn('admin@example.com', 'ADMIN'));
  user = await signIn('user@example.com', 'USER');
});

afterAll(() => prisma.$disconnect());

describe('доступ', () => {
  it('гість отримує 401, USER — 403, і дані не змінюються', async () => {
    for (const [cookie, status] of [
      ['', 401],
      [user.cookie, 403],
    ] as const) {
      expect((await profiles(cookie)).status).toBe(status);
      expect((await upload('content', pilotFile, cookie)).status).toBe(status);
      expect((await upload('vacancies', '{"vacancies":[]}', cookie)).status).toBe(status);
      expect((await post('profiles/publish', cookie).send(target)).status).toBe(status);
    }
    expect(await prisma.profession.count()).toBe(0);
  });

  it('відхиляє запит з іншого джерела', async () => {
    const response = await upload('content', pilotFile).set('Origin', 'https://evil.example');
    expect(response.status).toBe(403);
    expect(await prisma.profession.count()).toBe(0);
  });
});

describe('імпорт файлу', () => {
  it('приймає файли каталогу й вакансій і звітує про зміни', async () => {
    const first = await upload('content', `\uFEFF${pilotFile}`);
    expect(first.status).toBe(200);
    expect(first.body.result.questions).toEqual({ created: 44, updated: 0, unchanged: 0 });
    expect((await upload('content', pilotFile)).body.result.questions).toEqual({
      created: 0,
      updated: 0,
      unchanged: 44,
    });

    const vacancy = {
      source: 'fixture',
      externalId: '1',
      title: 'Trainee',
      ...target,
      levelSource: 'EXPLICIT',
      publishedAt: null,
      skills: ['html'],
      skillsProcessed: true,
    };
    const vacancies = await upload('vacancies', JSON.stringify({ vacancies: [vacancy] }));
    expect(vacancies.body).toEqual({
      result: { vacancies: { created: 1, updated: 0, unchanged: 0 } },
    });
  });

  it('помилковий пакет відхиляє повністю та називає всі місця', async () => {
    const content = pilot();
    content.questions[0]!.topic = 'missing';
    content.materials[0]!.topic = 'missing';
    const response = await importContent(content);
    expect(response.status).toBe(422);
    expect(response.body.error).toMatchObject({
      code: 'IMPORT_REJECTED',
      issues: [{ path: 'questions[0].topic' }, { path: 'materials[0].topic' }],
    });
    expect(await prisma.profession.count()).toBe(0);
  });

  it('розрізняє некоректний JSON, інший тип і завеликий файл', async () => {
    const broken = await upload('content', '{"topics": [');
    expect(broken.status).toBe(422);
    expect(broken.body.error.issues[0].message).toMatch(/^Некоректний JSON/);

    const text = await post('import/content').type('text').send(pilotFile);
    expect([text.status, text.body.error.code]).toEqual([415, 'UNSUPPORTED_FILE']);
    expect((await post('import/content')).status).toBe(415);

    const large = await upload('content', ' '.repeat(10 * 1024 * 1024 + 1));
    expect([large.status, large.body.error.code]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
  });
});

describe('публікація', () => {
  it('готовий профіль стає доступним для вибору, а його вимоги більше не змінюються', async () => {
    await upload('content', pilotFile);
    expect((await profiles()).body).toEqual({
      minSampleSize: 30,
      profiles: [
        {
          profession: { key: 'frontend-pilot', name: expect.any(String) },
          level: 'TRAINEE',
          status: 'DRAFT',
          publishedAt: null,
          sampleSize: 0,
          issues: [],
        },
      ],
    });

    const response = await post('profiles/publish').send(target);
    expect(response.status).toBe(200);
    expect(response.body.profiles[0]).toMatchObject({
      status: 'PUBLISHED',
      publishedAt: expect.any(String),
      issues: [],
    });
    const available = await request(app).get('/api/career/profiles').set('Cookie', user.cookie);
    expect(available.body.profiles).toHaveLength(1);

    const changed = pilot();
    changed.profiles[0]!.skills[0]!.expertWeight = 0.5;
    expect((await importContent(changed)).status).toBe(422);
    expect((await post('profiles/publish').send(target)).status).toBe(409);
  });

  it('неповний профіль лишається Draft, причини збігаються зі списком', async () => {
    await importContent({ ...pilot(), materials: [] });
    const { issues } = (await profiles()).body.profiles[0];
    expect(issues).toHaveLength(2);

    const response = await post('profiles/publish').send(target);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PROFILE_NOT_READY');
    expect(response.body.error.issues.map((i: { message: string }) => i.message)).toEqual(issues);
    expect((await profiles()).body.profiles[0].status).toBe('DRAFT');
  });

  it('відхиляє некоректний і невідомий профіль', async () => {
    expect((await post('profiles/publish').send({ ...target, level: 'SENIOR' })).status).toBe(400);
    expect((await post('profiles/publish').send(target)).status).toBe(409);
  });
});

describe('імпорт після публікації', () => {
  beforeEach(async () => {
    await upload('content', pilotFile);
    await post('profiles/publish').send(target);
  });

  it('замінює помилкове питання, але не дає опустити банк нижче мінімуму', async () => {
    const content = pilot();
    const question = content.questions.find(({ key }) => key === 'css-basics-d1-1')!;
    question.active = false;
    const patch = { ...content, questions: [question] };
    expect((await importContent(patch)).status).toBe(422);

    patch.questions.push({ ...question, key: 'css-basics-d1-9', active: true });
    expect((await importContent(patch)).body.result.questions).toEqual({
      created: 1,
      updated: 1,
      unchanged: 0,
    });
    const old = await prisma.question.findUniqueOrThrow({ where: { key: question.key } });
    expect(old.active).toBe(false);
  });

  it('не змінює активного плану користувача', async () => {
    await selectGoal(prisma, user.id, target);
    const { id: topicId } = await prisma.topic.findUniqueOrThrow({ where: { key: 'html-basics' } });
    await prisma.testAttempt.create({
      data: {
        userId: user.id,
        topicId,
        status: 'COMPLETED',
        level: 1,
        finishedAt: new Date(),
        items: [],
      },
    });
    const career = request(app).post('/api/career/roadmap');
    const created = await career.set('Cookie', user.cookie).set('Origin', appOrigin);
    expect(created.body.roadmap.steps).toHaveLength(2);

    const content = pilot();
    content.questions[0]!.prompt += ' (уточнено)';
    expect((await importContent(content)).status).toBe(200);

    const after = await request(app).get('/api/career/roadmap').set('Cookie', user.cookie);
    expect(after.body).toEqual(created.body);
  });
});

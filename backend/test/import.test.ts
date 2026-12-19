import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadQuestionPool } from '../src/content/question-bank.js';
import { prisma } from '../src/db.js';
import { ImportError } from '../src/import/errors.js';
import { importContent } from '../src/import/import-content.js';
import { importVacancies } from '../src/import/import-vacancies.js';
import type { ContentPackage, VacanciesPackage } from '../src/import/schemas.js';

const readFixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const content = (): ContentPackage => readFixture('content.json');
const vacancies = (): VacanciesPackage => readFixture('vacancies.json');

const counts = (created: number, updated: number, unchanged: number) => ({
  created,
  updated,
  unchanged,
});

/** Усі дані каталогу й вакансій, щоб порівнювати стан БД до та після імпорту. */
const snapshot = async () => ({
  professions: await prisma.profession.findMany({ orderBy: { id: 'asc' } }),
  skills: await prisma.skill.findMany({ orderBy: { id: 'asc' } }),
  topics: await prisma.topic.findMany({ orderBy: { id: 'asc' } }),
  dependencies: await prisma.topicDependency.findMany({
    orderBy: [{ topicId: 'asc' }, { prerequisiteId: 'asc' }],
  }),
  profiles: await prisma.professionProfile.findMany({
    orderBy: { id: 'asc' },
    include: { skills: { orderBy: { skillId: 'asc' } }, topics: { orderBy: { topicId: 'asc' } } },
  }),
  questions: await prisma.question.findMany({ orderBy: { id: 'asc' } }),
  materials: await prisma.learningMaterial.findMany({ orderBy: { id: 'asc' } }),
  vacancies: await prisma.vacancy.findMany({
    orderBy: { id: 'asc' },
    include: { skills: { orderBy: { skillId: 'asc' } } },
  }),
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills RESTART IDENTITY CASCADE`;
});

afterAll(() => prisma.$disconnect());

describe('importContent', () => {
  it('створює каталог; повторний імпорт нічого не змінює', async () => {
    expect(await importContent(prisma, content())).toEqual({
      professions: counts(1, 0, 0),
      skills: counts(2, 0, 0),
      topics: counts(3, 0, 0),
      profiles: counts(1, 0, 0),
      questions: counts(2, 0, 0),
      materials: counts(2, 0, 0),
    });
    const before = await snapshot();
    expect(before.dependencies).toHaveLength(2);
    expect(before.profiles[0]).toMatchObject({ status: 'DRAFT' });
    expect(before.profiles[0]?.topics.filter((t) => t.isBase)).toHaveLength(2);

    expect(await importContent(prisma, content())).toEqual({
      professions: counts(0, 0, 1),
      skills: counts(0, 0, 2),
      topics: counts(0, 0, 3),
      profiles: counts(0, 0, 1),
      questions: counts(0, 0, 2),
      materials: counts(0, 0, 2),
    });
    expect(await snapshot()).toEqual(before);
  });

  it('оновлює записи зі збереженням ID і не видаляє відсутні у файлі', async () => {
    await importContent(prisma, content());
    const before = await snapshot();

    const changed = content();
    changed.professions = [];
    changed.skills = [{ key: 'html', name: 'HTML5' }];
    changed.topics = [{ ...changed.topics[0]!, prerequisites: ['js-basics'] }];
    changed.profiles[0]!.topics.pop();
    changed.questions = [];
    changed.materials = [];
    expect(await importContent(prisma, changed)).toEqual({
      professions: counts(0, 0, 0),
      skills: counts(0, 1, 0),
      topics: counts(0, 1, 0),
      profiles: counts(0, 1, 0),
      questions: counts(0, 0, 0),
      materials: counts(0, 0, 0),
    });

    const after = await snapshot();
    expect(after.skills.map((s) => s.name)).toEqual(['HTML5', 'JavaScript']);
    expect(after.topics).toEqual(before.topics);
    expect(after.dependencies).toHaveLength(1);
    expect(after.profiles[0]?.id).toBe(before.profiles[0]?.id);
    expect(after.profiles[0]?.topics).toHaveLength(2);
    expect(after.questions).toEqual(before.questions);
    expect(after.materials).toEqual(before.materials);
  });

  it('оновлює питання й матеріали за ключем', async () => {
    await importContent(prisma, content());
    const before = await snapshot();

    const { questions, materials } = content();
    const [diagnostic, practice] = questions;
    const options = [...diagnostic!.options].reverse();
    const link = { ...materials[1]!, key: 'html-basics-article' };
    expect(
      await importContent(prisma, {
        questions: [{ ...diagnostic!, options }, practice],
        materials: [link],
      }),
    ).toMatchObject({ questions: counts(0, 1, 1), materials: counts(0, 1, 0) });

    const after = await snapshot();
    expect(after.questions).toEqual([{ ...before.questions[0], options }, before.questions[1]]);
    expect(after.materials[0]).toMatchObject({
      id: before.materials[0]?.id,
      type: 'LINK',
      body: null,
      url: 'https://example.com/reference',
    });
  });

  it('віддає діагностичні та практичні питання окремо, без вимкнених', async () => {
    const changed = content();
    const [diagnostic] = changed.questions;
    changed.questions.push({ ...diagnostic!, key: 'disabled', active: false });
    await importContent(prisma, changed);

    const topic = await prisma.topic.findUniqueOrThrow({ where: { key: 'html-basics' } });
    const keys = async (purpose: 'DIAGNOSTIC' | 'PRACTICE') =>
      (await loadQuestionPool(prisma, topic.id, purpose)).map(({ key }) => key);
    expect(await keys('DIAGNOSTIC')).toEqual(['html-basics-d1-1']);
    expect(await keys('PRACTICE')).toEqual(['html-basics-p1-1']);
  });

  it('некоректний пакет нічого не записує', async () => {
    const invalid = content();
    invalid.topics[0]!.prerequisites.push('unknown');
    await expect(importContent(prisma, invalid)).rejects.toBeInstanceOf(ImportError);
    expect((await snapshot()).professions).toEqual([]);
  });

  it('скасовує вже виконані записи, якщо БД повернула помилку', async () => {
    // Нульовий символ проходить валідацію, але PostgreSQL не зберігає його в TEXT.
    const broken = content();
    broken.topics[2]!.name = 'a\u0000b';
    await expect(importContent(prisma, broken)).rejects.toThrow();
    const after = await snapshot();
    expect(after.professions).toEqual([]);
    expect(after.skills).toEqual([]);
  });

  it('відхиляє весь пакет, якщо він змінює Published-профіль', async () => {
    await importContent(prisma, content());
    await prisma.professionProfile.updateMany({
      data: { status: 'PUBLISHED', publishedAt: new Date(), sampleSize: 0 },
    });
    const before = await snapshot();

    const changed = content();
    changed.skills.push({ key: 'css', name: 'CSS' });
    changed.profiles[0]!.skills[0]!.expertWeight = 0.5;
    await expect(importContent(prisma, changed)).rejects.toBeInstanceOf(ImportError);
    expect(await snapshot()).toEqual(before);

    expect((await importContent(prisma, content())).profiles).toEqual(counts(0, 0, 1));
    expect(await snapshot()).toEqual(before);
  });
});

describe('importVacancies', () => {
  beforeEach(() => importContent(prisma, content()));

  it('створює вакансії; повторний імпорт нічого не змінює', async () => {
    expect(await importVacancies(prisma, vacancies())).toEqual({ vacancies: counts(2, 0, 0) });
    const before = await snapshot();
    expect(before.vacancies.map((v) => v.skills.length)).toEqual([2, 0]);

    expect(await importVacancies(prisma, vacancies())).toEqual({ vacancies: counts(0, 0, 2) });
    expect(await snapshot()).toEqual(before);
  });

  it('оновлює змінену вакансію і не видаляє відсутню', async () => {
    await importVacancies(prisma, vacancies());
    const changed = vacancies();
    changed.vacancies.pop();
    changed.vacancies[0]!.skills = ['html'];
    expect(await importVacancies(prisma, changed)).toEqual({ vacancies: counts(0, 1, 0) });
    expect((await snapshot()).vacancies.map((v) => v.skills.length)).toEqual([1, 0]);
  });

  it('відхиляє весь пакет через одну невідому навичку', async () => {
    const invalid = vacancies();
    invalid.vacancies[1]!.skills = ['unknown'];
    await expect(importVacancies(prisma, invalid)).rejects.toMatchObject({
      issues: [{ path: 'vacancies[1].skills[0]' }],
    });
    expect((await snapshot()).vacancies).toEqual([]);
  });

  it('імпортує пакет, більший за один batch', async () => {
    const [template] = vacancies().vacancies;
    const many = Array.from({ length: 2500 }, (_, i) => ({ ...template!, externalId: String(i) }));
    expect(await importVacancies(prisma, { vacancies: many })).toEqual({
      vacancies: counts(2500, 0, 0),
    });
    expect(await prisma.vacancySkill.count()).toBe(5000);
  });
});

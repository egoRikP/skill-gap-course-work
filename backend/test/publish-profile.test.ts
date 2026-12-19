import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PublishError, publishProfile } from '../src/content/publish-profile.js';
import { prisma } from '../src/db.js';
import { ImportError } from '../src/import/errors.js';
import { importContent } from '../src/import/import-content.js';
import { importVacancies } from '../src/import/import-vacancies.js';
import type { ContentPackage, VacanciesPackage } from '../src/import/schemas.js';

const pilot = (): ContentPackage =>
  JSON.parse(readFileSync(new URL('../../data/content.pilot.json', import.meta.url), 'utf8'));
const target = { profession: 'frontend-pilot', level: 'TRAINEE' } as const;

const vacancies = (count: number, skills: string[], publishedAt: string, offset = 0) =>
  Array.from({ length: count }, (_, i): VacanciesPackage['vacancies'][number] => ({
    source: 'fixture',
    externalId: String(offset + i),
    title: 'Frontend Trainee',
    profession: target.profession,
    level: target.level,
    levelSource: 'EXPLICIT',
    publishedAt,
    skills,
    skillsProcessed: true,
  }));

const loadProfile = () =>
  prisma.professionProfile.findFirstOrThrow({
    include: { skills: { orderBy: { skill: { key: 'asc' } }, include: { skill: true } } },
  });

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills RESTART IDENTITY CASCADE`;
  await importContent(prisma, pilot());
});

afterAll(() => prisma.$disconnect());

describe('publishProfile', () => {
  it('публікує пілот і фіксує D, E, W та параметри вибірки', async () => {
    await importVacancies(prisma, {
      vacancies: [
        ...vacancies(30, ['html', 'css'], '2022-03-01'),
        ...vacancies(10, ['html'], '2023-05-01', 30),
      ],
    });
    await publishProfile(prisma, target);

    const profile = await loadProfile();
    expect(profile).toMatchObject({
      status: 'PUBLISHED',
      publishedAt: expect.any(Date),
      sampleSize: 40,
      sampleSources: ['fixture'],
      sampleFrom: new Date('2022-03-01'),
      sampleTo: new Date('2023-05-01'),
    });
    const [css, html] = profile.skills;
    expect(css).toMatchObject({ marketShare: 0.75, expertWeight: 0.9 });
    expect(css?.weight).toBeCloseTo(0.825);
    expect(html).toMatchObject({ marketShare: 1, expertWeight: 0.9 });
    expect(html?.weight).toBeCloseTo(0.95);
  });

  it('без вакансій публікує з експертними вагами', async () => {
    await publishProfile(prisma, target);
    const profile = await loadProfile();
    expect(profile).toMatchObject({ sampleSize: 0, sampleSources: [], sampleFrom: null });
    expect(profile.skills.map((s) => [s.marketShare, s.weight])).toEqual([
      [null, 0.9],
      [null, 0.9],
    ]);
  });

  it('неготовий профіль лишається Draft без змін', async () => {
    await prisma.learningMaterial.deleteMany();
    const before = await loadProfile();
    const error = await publishProfile(prisma, target).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PublishError);
    expect((error as PublishError).issues).toHaveLength(2);
    expect(await loadProfile()).toEqual(before);
  });

  it('після публікації імпорт і нові вакансії не змінюють вимог і ваг', async () => {
    await publishProfile(prisma, target);
    const before = await loadProfile();

    const changed = pilot();
    changed.profiles[0]!.skills[0]!.expertWeight = 0.5;
    await expect(importContent(prisma, changed)).rejects.toBeInstanceOf(ImportError);
    await importContent(prisma, pilot());
    await importVacancies(prisma, { vacancies: vacancies(30, ['css'], '2023-01-01') });
    await expect(publishProfile(prisma, target)).rejects.toBeInstanceOf(PublishError);

    expect(await loadProfile()).toEqual(before);
  });

  it('БД не приймає стан Published без даних публікації', async () => {
    await expect(
      prisma.professionProfile.updateMany({ data: { status: 'PUBLISHED' } }),
    ).rejects.toThrow('profession_profiles_publication_check');
  });
});

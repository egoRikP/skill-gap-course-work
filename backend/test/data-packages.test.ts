import { afterAll, beforeEach, expect, it } from 'vitest';
import { loadDataPackages } from '../src/cli/data-packages.js';
import { prisma } from '../src/db.js';

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
});

afterAll(() => prisma.$disconnect());

it('готує всі п’ять професій, а повторно нічого не змінює', { timeout: 60_000 }, async () => {
  const first = await loadDataPackages(prisma);
  expect(first).toHaveLength(10);
  expect(first.every(({ isPublished }) => isPublished)).toBe(true);
  expect(new Set(first.map(({ profession }) => profession))).toEqual(
    new Set(['frontend', 'backend-nodejs', 'data-analyst', 'full-stack', 'ai-ml-engineer']),
  );

  const readState = async () => ({
    profiles: await prisma.professionProfile.findMany({
      include: { skills: { orderBy: { skillId: 'asc' } } },
      orderBy: { id: 'asc' },
    }),
    vacancies: await prisma.vacancy.count(),
  });
  const before = await readState();
  expect(before.vacancies).toBe(1701);
  expect(before.profiles.every(({ status, sampleSize }) => status === 'PUBLISHED' && sampleSize! >= 30)).toBe(true);

  const second = await loadDataPackages(prisma);
  expect(second.some(({ isPublished }) => isPublished)).toBe(false);
  expect(await readState()).toEqual(before);
});

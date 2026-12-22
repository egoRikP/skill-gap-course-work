import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDemoUser } from '../src/cli/demo-user.js';
import { publishProfile } from '../src/content/publish-profile.js';
import { prisma } from '../src/db.js';
import { importContent } from '../src/import/import-content.js';

const content = JSON.parse(
  readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8'),
);
const credentials = { email: 'demo@example.com', password: 'correct horse' };

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills, users RESTART IDENTITY CASCADE`;
  await importContent(prisma, content);
});

afterAll(() => prisma.$disconnect());

describe('createDemoUser', () => {
  it('проходить діагностику й формує план із навчанням і невідомими темами', async () => {
    await publishProfile(prisma, { profession: 'frontend', level: 'JUNIOR' });
    const { steps } = await createDemoUser(prisma, credentials);

    const learning = steps.filter(({ type }) => type === 'LEARNING');
    expect(learning.map(({ topic, confirmedLevel }) => [topic.key, confirmedLevel])).toEqual(
      expect.arrayContaining([
        ['css-basics', 1],
        ['js-basics', 2],
      ]),
    );
    expect(learning).toHaveLength(2);
    expect(steps.filter(({ type }) => type === 'DIAGNOSTIC')).toHaveLength(7);
    await expect(createDemoUser(prisma, credentials)).rejects.toThrow('вже зареєстровано');
  });

  it('без опублікованого профілю не створює користувача', async () => {
    await expect(createDemoUser(prisma, credentials)).rejects.toThrow('опублікуйте');
    expect(await prisma.user.count()).toBe(0);
  });
});

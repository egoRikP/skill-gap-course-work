import { afterAll, expect, it } from 'vitest';
import { prisma } from '../src/db.js';

afterAll(() => prisma.$disconnect());

it('тести підключено до ізольованої тестової БД', async () => {
  const rows = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  expect(rows[0]?.name).toMatch(/_test$/);
});

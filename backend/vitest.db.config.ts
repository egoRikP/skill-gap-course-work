import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');

const url = process.env.TEST_DATABASE_URL;
// Тести очищують таблиці, тому дозволяємо лише БД із суфіксом _test.
if (!url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL має вказувати на окрему БД із назвою, що закінчується на _test');
}
// Успадковують і Prisma CLI у globalSetup, і тестові процеси.
process.env.DATABASE_URL = url;

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: 'test/migrate.ts',
    fileParallelism: false,
  },
});

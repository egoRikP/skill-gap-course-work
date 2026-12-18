import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Уже задані змінні середовища мають пріоритет над .env.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Без env(): генерація клієнта не потребує DATABASE_URL.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});

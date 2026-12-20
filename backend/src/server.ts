import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { parseAppOrigin, parseJwtSecret, parsePort } from './config.js';
import { prisma } from './db.js';

const port = parsePort(process.env.PORT);
const appOrigin = parseAppOrigin(process.env.APP_ORIGIN);
const jwtSecret = parseJwtSecret(process.env.JWT_SECRET);
const origin = `http://localhost:${port}`;
const dir = fileURLToPath(new URL('../../frontend/dist', import.meta.url));
const hasFrontend = existsSync(dir);

// Не запускаємо сервер без доступної БД.
try {
  await prisma.$queryRaw`SELECT 1`;
} catch (error) {
  console.error('Немає підключення до БД. Перевірте PostgreSQL і DATABASE_URL.');
  console.error(error instanceof Error ? error.message.trim() : error);
  process.exit(1);
}

createApp({ prisma, appOrigin, jwtSecret, ...(hasFrontend && { frontend: { dir, origin } }) }).listen(port, (error) => {
  if (error) throw error;
  console.log(`${hasFrontend ? 'Застосунок' : 'Backend'}: ${origin}`);
});

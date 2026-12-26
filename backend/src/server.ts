import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import {
  parseAppOrigin,
  parseGoogleConfig,
  parseJwtSecret,
  parsePort,
  parseTrustProxy,
} from './config.js';
import { prisma } from './db.js';

const port = parsePort(process.env.PORT);
// На Render публічна адреса відома й без налаштування; власний домен задають через APP_ORIGIN.
const appOrigin = parseAppOrigin(process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL);
const jwtSecret = parseJwtSecret(process.env.JWT_SECRET);
const google = parseGoogleConfig(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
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

const frontend = hasFrontend ? { dir, origin } : undefined;
createApp({ prisma, appOrigin, jwtSecret, google, frontend, trustProxy }).listen(port, (error) => {
  if (error) throw error;
  console.log(`${hasFrontend ? 'Застосунок' : 'Backend'}: ${origin}`);
});

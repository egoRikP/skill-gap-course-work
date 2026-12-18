import { createApp } from './app.js';
import { parseAppOrigin, parsePort } from './config.js';
import { prisma } from './db.js';

const port = parsePort(process.env.PORT);
const appOrigin = parseAppOrigin(process.env.APP_ORIGIN);

// Не запускаємо сервер без доступної БД.
try {
  await prisma.$queryRaw`SELECT 1`;
} catch (error) {
  console.error('Немає підключення до БД. Перевірте PostgreSQL і DATABASE_URL.');
  console.error(error instanceof Error ? error.message.trim() : error);
  process.exit(1);
}

createApp({ prisma, appOrigin }).listen(port, (error) => {
  if (error) throw error;
  console.log(`Backend: http://localhost:${port}`);
});

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { prisma } from '../db.js';
import { ImportError } from '../import/errors.js';
import { importContent } from '../import/import-content.js';
import { importVacancies } from '../import/import-vacancies.js';
import { parseJson } from '../import/schemas.js';

const importers = { content: importContent, vacancies: importVacancies };

const [kind, file] = process.argv.slice(2);

if (!file || (kind !== 'content' && kind !== 'vacancies')) {
  console.error('Використання: npm run import:content|import:vacancies -- <файл.json>');
  process.exit(1);
}

try {
  // INIT_CWD — директорія, з якої запущено npm: шлях до файлу відносний до неї.
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
  const result = await importers[kind](prisma, parseJson(await readFile(path, 'utf8')));
  console.log('Імпорт завершено');
  console.table(result);
} catch (error) {
  process.exitCode = 1;
  if (error instanceof ImportError) {
    console.error(`${error.message}, дані не змінено. Помилок: ${error.issues.length}`);
    for (const { path, message } of error.issues) {
      console.error(`- ${path ? `${path}: ` : ''}${message}`);
    }
  } else {
    console.error(error instanceof Error ? error.message.trim() : error);
  }
} finally {
  await prisma.$disconnect();
}

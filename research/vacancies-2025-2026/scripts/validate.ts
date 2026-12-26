/**
 * Перевіряє підготовлені файли тим самим кодом, що й імпортер, але без БД і без імпорту.
 * Запуск із кореня репозиторію: node backend/node_modules/tsx/dist/cli.mjs research/vacancies-2025-2026/scripts/validate.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import { contentSchema, parseJson, parsePackage, vacanciesSchema } from '../../../backend/src/import/schemas.js';
import { validateVacancies } from '../../../backend/src/import/validate.js';

const data = new URL('../../../data/', import.meta.url);
const read = (base: URL, name: string) => parseJson(readFileSync(new URL(name, base), 'utf8'));
const files = (base: URL, pattern: RegExp) => readdirSync(base).filter((name) => pattern.test(name));

const catalog = files(data, /^content(?!\.pilot).*\.json$/).map((name) => parsePackage(contentSchema, read(data, name)));
const known = {
  professions: new Set(catalog.flatMap(({ professions }) => professions.map(({ key }) => key))),
  skills: new Set(catalog.flatMap(({ skills }) => skills.map(({ key }) => key))),
};
const load = (base: URL, name: string) => parsePackage(vacanciesSchema, read(base, name)).vacancies;
const current = files(data, /^vacancies(?!.*\.additional\.json$).*\.json$/).flatMap((name) => load(data, name));
const id = (v: { source: string; externalId: string }) => `${v.source}|${v.externalId}`;
const taken = new Set(current.map(id));

let problems = 0;
const fail = (message: string) => {
  problems += 1;
  console.error(`- ${message}`);
};
for (const name of files(data, /^vacancies.*\.additional\.json$/)) {
  const vacancies = load(data, name);
  const own = name.replace(/^vacancies\.?|\.?additional\.json$/g, '') || 'frontend';
  for (const { path, message } of validateVacancies({ vacancies }, known)) fail(`${name} ${path}: ${message}`);
  for (const vacancy of vacancies) {
    if (taken.has(id(vacancy))) fail(`${name}: повтор ${id(vacancy)}`);
    taken.add(id(vacancy));
    if (vacancy.profession !== own) fail(`${name}: чужа професія ${vacancy.profession}`);
    if (!/^202[56]-/.test(vacancy.publishedAt ?? '') || vacancy.publishedAt! > '2026-12-26') {
      fail(`${name}: дата ${vacancy.publishedAt} ${id(vacancy)}`);
    }
  }
  const count = (level: string) => vacancies.filter((v) => v.level === level).length;
  console.log(`${name}: ${vacancies.length} (Trainee ${count('TRAINEE')}, Junior ${count('JUNIOR')})`);
}
console.log(problems === 0 ? 'Помилок немає' : `Помилок: ${problems}`);
process.exitCode = problems === 0 ? 0 : 1;

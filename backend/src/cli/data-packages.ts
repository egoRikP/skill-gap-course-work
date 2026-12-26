import { readFile } from 'node:fs/promises';
import { publishProfile } from '../content/publish-profile.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { Level } from '../generated/prisma/enums.js';
import { importContent } from '../import/import-content.js';
import { importVacancies } from '../import/import-vacancies.js';
import { parseJson } from '../import/schemas.js';

/** Порядок важливий: наступні пакети посилаються на теми попередніх. */
const PACKAGES = [
  { profession: 'frontend', suffix: '' },
  { profession: 'backend-nodejs', suffix: '.backend-nodejs' },
  { profession: 'data-analyst', suffix: '.data-analyst' },
  { profession: 'full-stack', suffix: '.full-stack' },
  { profession: 'ai-ml-engineer', suffix: '.ai-ml-engineer' },
];
const DATA_DIR = new URL('../../../data/', import.meta.url);

export interface LoadedProfile {
  profession: string;
  level: Level;
  /** false — профіль опубліковано раніше, його ваги не змінено. */
  isPublished: boolean;
}

/**
 * Імпортує пакети всіх професій і публікує чернетки. Вакансії йдуть перед публікацією,
 * бо саме тоді фіксуються ваги. Повторний запуск продовжує з місця, де зупинився попередній.
 */
export async function loadDataPackages(prisma: PrismaClient): Promise<LoadedProfile[]> {
  for (const { suffix } of PACKAGES) {
    await importContent(prisma, await readData(`content${suffix}.json`));
    await importVacancies(prisma, await readData(`vacancies${suffix}.json`));
    await importVacancies(prisma, await readData(`vacancies${suffix}.additional.json`));
  }

  // Чернетки інших професій, наприклад пілотної, не чіпаємо.
  const profiles = await prisma.professionProfile.findMany({
    where: { profession: { key: { in: PACKAGES.map(({ profession }) => profession) } } },
    select: { level: true, status: true, profession: { select: { key: true } } },
    orderBy: { id: 'asc' },
  });
  const loaded: LoadedProfile[] = [];
  for (const { level, status, profession } of profiles) {
    const isPublished = status === 'DRAFT';
    if (isPublished) await publishProfile(prisma, { profession: profession.key, level });
    loaded.push({ profession: profession.key, level, isPublished });
  }
  return loaded;
}

const readData = async (name: string) => parseJson(await readFile(new URL(name, DATA_DIR), 'utf8'));

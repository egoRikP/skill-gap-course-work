import type { PrismaClient } from '../generated/prisma/client.js';
import type { Level } from '../generated/prisma/enums.js';
import { loadVacancySample, sampleWhere } from './profile-weights.js';
import { countSkillFrequencies, MIN_SAMPLE_SIZE } from './skill-weights.js';

export interface ProfessionOption {
  key: string;
  name: string;
  levels: Level[];
  /** Роки публікації вакансій, від найновішого. */
  years: number[];
}

export interface MarketAnalytics {
  /** N — кількість успішно опрацьованих вакансій. */
  sampleSize: number;
  /** За меншої вибірки частоти ненадійні. */
  minSampleSize: number;
  sources: string[];
  /** Місяці публікації (РРРР-ММ) першої та останньої вакансії вибірки. */
  period: { from: string; to: string } | null;
  /** share — частка вакансій, у яких згадано навичку (D). */
  skills: { key: string; name: string; vacancyCount: number; share: number }[];
}

const LEVEL_ORDER: Level[] = ['TRAINEE', 'JUNIOR'];

/** Лише професії, для яких є опрацьовані вакансії з відомим рівнем. */
export async function listProfessions(prisma: PrismaClient): Promise<ProfessionOption[]> {
  const [professions, groups] = await Promise.all([
    prisma.profession.findMany({ orderBy: { id: 'asc' } }),
    prisma.vacancy.groupBy({
      by: ['professionId', 'level', 'publishedAt'],
      where: { skillsProcessed: true, level: { not: null } },
    }),
  ]);

  return professions.flatMap(({ id, key, name }) => {
    const own = groups.filter((group) => group.professionId === id);
    if (own.length === 0) return [];
    const levels = LEVEL_ORDER.filter((level) => own.some((group) => group.level === level));
    const years = new Set(own.flatMap((group) => group.publishedAt?.getUTCFullYear() ?? []));
    return [{ key, name, levels, years: [...years].sort((a, b) => b - a) }];
  });
}

/** Повертає null, якщо такої професії немає. Порожня вибірка помилкою не є. */
export async function getMarketAnalytics(
  prisma: PrismaClient,
  { profession, level, year }: { profession: string; level: Level; year?: number },
): Promise<MarketAnalytics | null> {
  const filter = {
    profession,
    level,
    ...(year !== undefined && {
      publishedFrom: new Date(Date.UTC(year, 0, 1)),
      publishedTo: new Date(Date.UTC(year, 11, 31)),
    }),
  };
  const processed = { ...sampleWhere(filter), skillsProcessed: true };

  const [known, vacancies, dates, sources, skills] = await Promise.all([
    prisma.profession.findUnique({ where: { key: profession }, select: { id: true } }),
    loadVacancySample(prisma, filter),
    prisma.vacancy.aggregate({
      where: processed,
      _min: { publishedAt: true },
      _max: { publishedAt: true },
    }),
    prisma.vacancy.groupBy({ by: ['source'], where: processed, orderBy: { source: 'asc' } }),
    prisma.skill.findMany({ select: { key: true, name: true } }),
  ]);
  if (!known) return null;

  const { sampleSize, vacancyCounts } = countSkillFrequencies(vacancies);
  const { _min: first, _max: last } = dates;

  return {
    sampleSize,
    minSampleSize: MIN_SAMPLE_SIZE,
    sources: sources.map(({ source }) => source),
    period:
      first.publishedAt && last.publishedAt
        ? { from: toMonth(first.publishedAt), to: toMonth(last.publishedAt) }
        : null,
    skills: skills
      .flatMap(({ key, name }) => {
        const vacancyCount = vacancyCounts.get(key);
        return vacancyCount ? [{ key, name, vacancyCount, share: vacancyCount / sampleSize }] : [];
      })
      .sort((a, b) => b.vacancyCount - a.vacancyCount || a.name.localeCompare(b.name)),
  };
}

function toMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}

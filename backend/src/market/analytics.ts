import type { PrismaClient } from '../generated/prisma/client.js';
import type { Level } from '../generated/prisma/enums.js';
import { loadSampleScope, loadVacancySample, type SampleFilter } from './profile-weights.js';
import { describeSkillSet, rankCombinations, type SkillCombination } from './skill-combinations.js';
import { calculateYearTrends, type YearTrend } from './skill-trends.js';
import { countSkillFrequencies, MIN_SAMPLE_SIZE } from './skill-weights.js';

export interface ProfessionOption {
  key: string;
  name: string;
  levels: Level[];
  /** Роки публікації вакансій, від найновішого. */
  years: number[];
  /** Навички, згадані у вакансіях професії, за назвою: варіанти для пошуку. */
  skills: SkillName[];
  /** Опубліковані профілі: їх можна обрати ціллю. skills — ключі навичок, які мають теми. */
  profiles: { level: Level; skills: string[] }[];
}

export interface SkillName {
  key: string;
  name: string;
}

export interface NamedCombination extends Omit<SkillCombination, 'skills'> {
  skills: SkillName[];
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
  /** Найпоширеніші комбінації з двох і трьох навичок. */
  pairs: NamedCombination[];
  triples: NamedCombination[];
}

export interface SkillSetAnalytics {
  sampleSize: number;
  minSampleSize: number;
  skills: SkillName[];
  /** Вакансії, у яких згадано всі вибрані навички. */
  vacancyCount: number;
  /** Support; null для порожньої вибірки. */
  share: number | null;
  /** confidence — частка серед вакансій із набором, share — серед усіх. */
  companions: (SkillName & { vacancyCount: number; confidence: number; share: number })[];
}

export interface SkillTrends {
  /** Вакансії, що увійшли до динаміки: сума N усіх років. */
  sampleSize: number;
  minSampleSize: number;
  sources: string[];
  period: { from: string; to: string } | null;
  /** Опрацьовані вакансії без дати публікації; до динаміки не входять. */
  undatedCount: number;
  /** Навички, для яких пораховано динаміку. */
  skills: SkillName[];
  /** Навички кожного року — у порядку skills. */
  years: (Omit<YearTrend, 'skills'> & {
    skills: { key: string; vacancyCount: number; share: number | null }[];
  })[];
}

export interface AnalyticsFilter {
  profession: string;
  level: Level;
  year?: number;
}

/** Скільки комбінацій кожного розміру віддаємо. */
const COMBINATION_LIMIT = 20;

/** Скільки найчастіших навичок показуємо в динаміці, доки нічого не вибрано. */
const DEFAULT_TREND_COUNT = 3;

const LEVEL_ORDER: Level[] = ['TRAINEE', 'JUNIOR'];

/** Лише професії, для яких є опрацьовані вакансії з відомим рівнем. */
export async function listProfessions(prisma: PrismaClient): Promise<ProfessionOption[]> {
  const where = { skillsProcessed: true, level: { not: null } };
  const [professions, groups] = await Promise.all([
    prisma.profession.findMany({
      orderBy: { id: 'asc' },
      include: {
        profiles: {
          where: { status: 'PUBLISHED' },
          select: {
            level: true,
            topics: { select: { topic: { select: { skill: { select: { key: true } } } } } },
          },
        },
      },
    }),
    prisma.vacancy.groupBy({ by: ['professionId', 'level', 'publishedAt'], where }),
  ]);
  const skills = new Map(
    await Promise.all(
      [...new Set(groups.map(({ professionId }) => professionId))].map(
        async (professionId) =>
          [
            professionId,
            await prisma.skill.findMany({
              where: { vacancies: { some: { vacancy: { ...where, professionId } } } },
              select: { key: true, name: true },
            }),
          ] as const,
      ),
    ),
  );

  return professions.flatMap(({ id, key, name, profiles }) => {
    const own = groups.filter((group) => group.professionId === id);
    if (own.length === 0) return [];
    const levels = LEVEL_ORDER.filter((level) => own.some((group) => group.level === level));
    const years = new Set(own.flatMap((group) => group.publishedAt?.getUTCFullYear() ?? []));
    return [
      {
        key,
        name,
        levels,
        years: [...years].sort((a, b) => b - a),
        skills: (skills.get(id) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
        profiles: LEVEL_ORDER.flatMap((level) => {
          const profile = profiles.find((item) => item.level === level);
          if (!profile) return [];
          return [{ level, skills: [...new Set(profile.topics.map(({ topic }) => topic.skill.key))].sort() }];
        }),
      },
    ];
  });
}

/** Повертає null, якщо такої професії немає. Порожня вибірка помилкою не є. */
export async function getMarketAnalytics(
  prisma: PrismaClient,
  query: AnalyticsFilter,
): Promise<MarketAnalytics | null> {
  const filter = toSampleFilter(query);

  const [known, vacancies, { sources, from, to }, skills] = await Promise.all([
    prisma.profession.findUnique({ where: { key: query.profession }, select: { id: true } }),
    loadVacancySample(prisma, filter),
    loadSampleScope(prisma, filter),
    prisma.skill.findMany({ select: { key: true, name: true } }),
  ]);
  if (!known) return null;

  const { sampleSize, vacancyCounts } = countSkillFrequencies(vacancies);
  const names = new Map(skills.map(({ key, name }) => [key, name]));
  const rank = (size: number): NamedCombination[] =>
    rankCombinations(vacancies, size, COMBINATION_LIMIT).map((combination) => ({
      ...combination,
      skills: combination.skills.map((key) => ({ key, name: names.get(key)! })),
    }));

  return {
    sampleSize,
    minSampleSize: MIN_SAMPLE_SIZE,
    sources,
    period: from && to ? { from: toMonth(from), to: toMonth(to) } : null,
    skills: skills
      .flatMap(({ key, name }) => {
        const vacancyCount = vacancyCounts.get(key);
        return vacancyCount ? [{ key, name, vacancyCount, share: vacancyCount / sampleSize }] : [];
      })
      .sort((a, b) => b.vacancyCount - a.vacancyCount || a.name.localeCompare(b.name)),
    pairs: rank(2),
    triples: rank(3),
  };
}

/**
 * Спільні згадки вибраних навичок і навички, які трапляються разом із ними.
 * Навичка каталогу без згадок дає нуль, а не помилку.
 */
export async function getSkillSetAnalytics(
  prisma: PrismaClient,
  { skills: selected, ...query }: AnalyticsFilter & { skills: string[] },
): Promise<SkillSetAnalytics | 'UNKNOWN_PROFESSION' | 'UNKNOWN_SKILL'> {
  const [known, vacancies, catalog] = await Promise.all([
    prisma.profession.findUnique({ where: { key: query.profession }, select: { id: true } }),
    loadVacancySample(prisma, toSampleFilter(query)),
    prisma.skill.findMany({ select: { key: true, name: true } }),
  ]);
  if (!known) return 'UNKNOWN_PROFESSION';
  const names = new Map(catalog.map(({ key, name }) => [key, name]));
  if (!selected.every((key) => names.has(key))) return 'UNKNOWN_SKILL';

  const { companions, ...stats } = describeSkillSet(vacancies, selected);
  return {
    ...stats,
    minSampleSize: MIN_SAMPLE_SIZE,
    skills: selected.map((key) => ({ key, name: names.get(key)! })),
    companions: companions.map(({ skill, ...companion }) => ({
      key: skill,
      name: names.get(skill)!,
      ...companion,
    })),
  };
}

/** Частоти навичок за роками; без вибору — для найчастіших навичок вибірки. */
export async function getSkillTrends(
  prisma: PrismaClient,
  { skills: selected, ...filter }: Omit<AnalyticsFilter, 'year'> & { skills?: string[] },
): Promise<SkillTrends | 'UNKNOWN_PROFESSION' | 'UNKNOWN_SKILL'> {
  const [known, vacancies, dates, catalog] = await Promise.all([
    prisma.profession.findUnique({ where: { key: filter.profession }, select: { id: true } }),
    loadVacancySample(prisma, filter),
    prisma.vacancy.groupBy({
      by: ['publishedAt'],
      where: {
        profession: { key: filter.profession },
        level: { not: null },
        skillsProcessed: true,
        publishedAt: { not: null },
      },
      orderBy: { publishedAt: 'asc' },
    }),
    prisma.skill.findMany({ select: { key: true, name: true } }),
  ]);
  if (!known) return 'UNKNOWN_PROFESSION';
  const names = new Map(catalog.map(({ key, name }) => [key, name]));
  if (selected?.some((key) => !names.has(key))) return 'UNKNOWN_SKILL';

  const dated = vacancies.filter(({ publishedAt }) => publishedAt !== null);
  const { sampleSize, vacancyCounts } = countSkillFrequencies(dated);
  const keys =
    selected ??
    [...vacancyCounts.keys()]
      .sort(
        (a, b) =>
          vacancyCounts.get(b)! - vacancyCounts.get(a)! ||
          names.get(a)!.localeCompare(names.get(b)!),
      )
      .slice(0, DEFAULT_TREND_COUNT);

  const coverage = dates.flatMap(({ publishedAt }) => publishedAt ?? []);
  // Межі періоду відкидають вакансії без дати, тож джерела відповідають графіку.
  const scope =
    sampleSize > 0
      ? await loadSampleScope(prisma, {
          ...filter,
          publishedFrom: coverage[0],
          publishedTo: coverage.at(-1),
        })
      : null;

  return {
    sampleSize,
    minSampleSize: MIN_SAMPLE_SIZE,
    sources: scope?.sources ?? [],
    period: scope?.from && scope.to ? { from: toMonth(scope.from), to: toMonth(scope.to) } : null,
    undatedCount: countSkillFrequencies(vacancies).sampleSize - sampleSize,
    skills: keys.map((key) => ({ key, name: names.get(key)! })),
    years: calculateYearTrends(dated, coverage, keys).map(({ skills, ...year }) => ({
      ...year,
      skills: skills.map(({ skill, ...frequency }) => ({ key: skill, ...frequency })),
    })),
  };
}

function toSampleFilter({ profession, level, year }: AnalyticsFilter): SampleFilter {
  return {
    profession,
    level,
    ...(year !== undefined && {
      publishedFrom: new Date(Date.UTC(year, 0, 1)),
      publishedTo: new Date(Date.UTC(year, 11, 31)),
    }),
  };
}

export function toMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}

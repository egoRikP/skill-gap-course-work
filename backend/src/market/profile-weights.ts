import type { Prisma } from '../generated/prisma/client.js';
import type { Level } from '../generated/prisma/enums.js';
import type { DatedVacancy } from './skill-trends.js';
import { calculateSkillWeights, countSkillFrequencies, type SkillWeight } from './skill-weights.js';

export interface SampleFilter {
  /** Стабільний ключ професії. */
  profession: string;
  level: Level;
  source?: string;
  /** Межі періоду включно; вакансії без дати тоді не потрапляють до вибірки. */
  publishedFrom?: Date;
  publishedTo?: Date;
}

/** Вакансії з невідомим рівнем до рівневої вибірки не входять. */
export function sampleWhere({
  profession,
  level,
  source,
  publishedFrom,
  publishedTo,
}: SampleFilter): Prisma.VacancyWhereInput {
  return {
    profession: { key: profession },
    level,
    source,
    ...((publishedFrom || publishedTo) && {
      publishedAt: { gte: publishedFrom, lte: publishedTo },
    }),
  };
}

export async function loadVacancySample(
  prisma: Prisma.TransactionClient,
  filter: SampleFilter,
): Promise<DatedVacancy[]> {
  const vacancies = await prisma.vacancy.findMany({
    where: sampleWhere(filter),
    select: {
      publishedAt: true,
      skillsProcessed: true,
      skills: { select: { skill: { select: { key: true } } } },
    },
  });
  return vacancies.map((vacancy) => ({
    publishedAt: vacancy.publishedAt,
    skillsProcessed: vacancy.skillsProcessed,
    skills: vacancy.skills.map(({ skill }) => skill.key),
  }));
}

export interface SampleScope {
  sources: string[];
  /** Найраніша й найпізніша дати публікації; null, якщо дат немає. */
  from: Date | null;
  to: Date | null;
}

/** Походження й період вакансій, що увійшли до N. */
export async function loadSampleScope(
  prisma: Prisma.TransactionClient,
  filter: SampleFilter,
): Promise<SampleScope> {
  const where = { ...sampleWhere(filter), skillsProcessed: true };
  const groups = await prisma.vacancy.groupBy({
    by: ['source'],
    where,
    orderBy: { source: 'asc' },
  });
  const { _min, _max } = await prisma.vacancy.aggregate({
    where,
    _min: { publishedAt: true },
    _max: { publishedAt: true },
  });
  return {
    sources: groups.map(({ source }) => source),
    from: _min.publishedAt,
    to: _max.publishedAt,
  };
}

/** Ваги навичок профілю за поточними даними БД; результат ніде не зберігається. */
export async function calculateProfileWeights(
  prisma: Prisma.TransactionClient,
  filter: SampleFilter,
): Promise<{ sampleSize: number; weights: SkillWeight[] }> {
  const profile = await prisma.professionProfile.findFirst({
    where: { profession: { key: filter.profession }, level: filter.level },
    select: {
      skills: {
        select: { expertWeight: true, skill: { select: { key: true } } },
        orderBy: { skill: { key: 'asc' } },
      },
    },
  });
  if (!profile) throw new Error(`Профіль ${filter.profession}/${filter.level} не знайдено`);

  const frequencies = countSkillFrequencies(await loadVacancySample(prisma, filter));
  return {
    sampleSize: frequencies.sampleSize,
    weights: calculateSkillWeights(
      frequencies,
      profile.skills.map(({ skill, expertWeight }) => ({ skill: skill.key, expertWeight })),
    ),
  };
}

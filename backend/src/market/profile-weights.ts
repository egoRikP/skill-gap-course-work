import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { Level } from '../generated/prisma/enums.js';
import {
  calculateSkillWeights,
  countSkillFrequencies,
  type SampleVacancy,
  type SkillWeight,
} from './skill-weights.js';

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
  prisma: PrismaClient,
  filter: SampleFilter,
): Promise<SampleVacancy[]> {
  const vacancies = await prisma.vacancy.findMany({
    where: sampleWhere(filter),
    select: { skillsProcessed: true, skills: { select: { skill: { select: { key: true } } } } },
  });
  return vacancies.map((vacancy) => ({
    skillsProcessed: vacancy.skillsProcessed,
    skills: vacancy.skills.map(({ skill }) => skill.key),
  }));
}

/** Ваги навичок профілю за поточними даними БД; результат ніде не зберігається. */
export async function calculateProfileWeights(
  prisma: PrismaClient,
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

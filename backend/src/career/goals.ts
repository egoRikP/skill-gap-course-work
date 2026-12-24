import { lockUser } from '../auth/users.js';
import { loadConfirmedLevels } from '../diagnostics/confirmed-levels.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { Level } from '../generated/prisma/enums.js';
import { selectInitialTopics } from './initial-topics.js';

export interface CareerProfile {
  profession: { key: string; name: string };
  level: Level;
  /** Назви навичок за спаданням зафіксованої ваги. */
  skills: string[];
  topicCount: number;
}

export interface CareerGoal {
  profession: { key: string; name: string };
  level: Level;
  selectedAt: Date;
  /** Скільки тем у профілі загалом. */
  topicCount: number;
  /** Теми початкової діагностики у рекомендованому порядку. */
  initialTopics: {
    key: string;
    name: string;
    skill: string;
    requiredLevel: number;
    confirmedLevel: number | null;
  }[];
}

/** Ціль з архіву: останній період, коли вона була поточною. */
export interface PreviousGoal {
  profession: { key: string; name: string };
  level: Level;
  selectedAt: Date;
  archivedAt: Date;
  /** Коли виконано всі вимоги; null — ціль не завершено. */
  completedAt: Date | null;
  topicCount: number;
  /** Скільки тем цілі підтверджено на потрібному рівні зараз, а не на час архівування. */
  knownTopicCount: number;
}

const profession = { select: { key: true, name: true } };

/** Профілі, які можна обрати ціллю. */
export async function listCareerProfiles(prisma: PrismaClient): Promise<CareerProfile[]> {
  const profiles = await prisma.professionProfile.findMany({
    where: { status: 'PUBLISHED' },
    orderBy: [{ professionId: 'asc' }, { level: 'asc' }],
    select: {
      level: true,
      profession,
      skills: {
        select: { skill: { select: { name: true } } },
        orderBy: [{ weight: 'desc' }, { skillId: 'asc' }],
      },
      _count: { select: { topics: true } },
    },
  });
  return profiles.map(({ _count, skills, ...profile }) => ({
    ...profile,
    skills: skills.map(({ skill }) => skill.name),
    topicCount: _count.topics,
  }));
}

export async function findCurrentGoal(
  prisma: Prisma.TransactionClient,
  userId: number,
): Promise<CareerGoal | null> {
  const roadmap = await prisma.roadmap.findFirst({
    where: { userId, archivedAt: null },
    select: {
      createdAt: true,
      profile: {
        select: {
          level: true,
          profession,
          skills: { select: { skillId: true, weight: true } },
          _count: { select: { topics: true } },
          topics: {
            where: { isBase: true },
            select: {
              topicId: true,
              requiredLevel: true,
              isBase: true,
              topic: { select: { key: true, name: true, skillId: true, skill: true } },
            },
          },
        },
      },
    },
  });
  if (!roadmap) return null;

  const { profile, createdAt } = roadmap;
  const weights = new Map(profile.skills.map(({ skillId, weight }) => [skillId, weight]));
  const candidates = profile.topics.map((item) => {
    const weight = weights.get(item.topic.skillId);
    if (weight == null) throw new Error(`Немає зафіксованої ваги для теми ${item.topic.key}`);
    return { ...item, weight };
  });
  const confirmedLevels = await loadConfirmedLevels(prisma, userId);

  return {
    profession: profile.profession,
    level: profile.level,
    selectedAt: createdAt,
    topicCount: profile._count.topics,
    initialTopics: selectInitialTopics(candidates, confirmedLevels).map(
      ({ topic, requiredLevel, confirmedLevel }) => ({
        key: topic.key,
        name: topic.name,
        skill: topic.skill.name,
        requiredLevel,
        confirmedLevel,
      }),
    ),
  };
}

/** Попередні цілі від найновішої, кожен профіль один раз; поточної серед них немає. */
export async function listPreviousGoals(
  prisma: PrismaClient,
  userId: number,
): Promise<PreviousGoal[]> {
  // Поточна ціль одна, тому порядок ID збігається з порядком архівування.
  const roadmaps = await prisma.roadmap.findMany({
    where: {
      userId,
      archivedAt: { not: null },
      profile: { roadmaps: { none: { userId, archivedAt: null } } },
    },
    orderBy: { id: 'desc' },
    distinct: ['profileId'],
    select: {
      createdAt: true,
      archivedAt: true,
      completedAt: true,
      profile: {
        select: {
          level: true,
          profession,
          topics: { select: { topicId: true, requiredLevel: true } },
        },
      },
    },
  });
  const confirmedLevels = await loadConfirmedLevels(prisma, userId);
  return roadmaps.map(({ createdAt, archivedAt, completedAt, profile }) => ({
    profession: profile.profession,
    level: profile.level,
    selectedAt: createdAt,
    archivedAt: archivedAt!,
    completedAt,
    topicCount: profile.topics.length,
    knownTopicCount: profile.topics.filter(
      ({ topicId, requiredLevel }) => (confirmedLevels.get(topicId) ?? 0) >= requiredLevel,
    ).length,
  }));
}

/**
 * Робить опублікований профіль поточною ціллю, а попередню архівує.
 * Повторний вибір тієї самої цілі нічого не змінює. Повертає null, якщо профіль недоступний.
 */
export function selectGoal(
  prisma: PrismaClient,
  userId: number,
  target: { profession: string; level: Level },
): Promise<CareerGoal | null> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);

    const profile = await tx.professionProfile.findFirst({
      where: {
        profession: { key: target.profession },
        level: target.level,
        status: 'PUBLISHED',
      },
      select: { id: true },
    });
    if (!profile) return null;

    const current = await tx.roadmap.findFirst({ where: { userId, archivedAt: null } });
    if (current?.profileId !== profile.id) {
      await tx.roadmap.updateMany({
        where: { userId, archivedAt: null },
        data: { archivedAt: new Date() },
      });
      await tx.roadmap.create({ data: { userId, profileId: profile.id } });
    }
    return findCurrentGoal(tx, userId);
  });
}

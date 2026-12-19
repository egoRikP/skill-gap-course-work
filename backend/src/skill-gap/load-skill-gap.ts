import { loadConfirmedLevels } from '../diagnostics/confirmed-levels.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { assessSkillGap } from './skill-gap.js';

/** Skill-Gap за поточною ціллю користувача; null, якщо ціль не обрано. */
export async function loadSkillGap(
  prisma: PrismaClient | Prisma.TransactionClient,
  userId: number,
) {
  const roadmap = await prisma.roadmap.findFirst({
    where: { userId, archivedAt: null },
    select: {
      profile: {
        select: {
          level: true,
          profession: { select: { key: true, name: true } },
          skills: { select: { skillId: true, weight: true } },
          topics: {
            orderBy: { topicId: 'asc' },
            select: {
              topicId: true,
              requiredLevel: true,
              topic: {
                select: {
                  key: true,
                  name: true,
                  skillId: true,
                  skill: { select: { name: true } },
                  prerequisites: { select: { prerequisiteId: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!roadmap) return null;

  const { profession, level, skills, topics } = roadmap.profile;
  const weights = new Map(skills.map(({ skillId, weight }) => [skillId, weight]));
  const confirmedLevels = await loadConfirmedLevels(prisma, userId);

  const requirements = topics.map(({ topicId, requiredLevel, topic }) => {
    const skillWeight = weights.get(topic.skillId);
    if (skillWeight == null) throw new Error(`Немає зафіксованої ваги для теми ${topic.key}`);
    return {
      topicId,
      key: topic.key,
      name: topic.name,
      skill: topic.skill.name,
      skillId: topic.skillId,
      skillWeight,
      requiredLevel,
      confirmedLevel: confirmedLevels.get(topicId) ?? null,
      prerequisiteIds: topic.prerequisites.map(({ prerequisiteId }) => prerequisiteId),
    };
  });
  return { profession, level, ...assessSkillGap(requirements) };
}

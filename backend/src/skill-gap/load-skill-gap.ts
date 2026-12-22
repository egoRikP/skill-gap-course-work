import { loadConfirmedLevels } from '../diagnostics/confirmed-levels.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { toMonth } from '../market/analytics.js';
import { MIN_SAMPLE_SIZE } from '../market/skill-weights.js';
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
          sampleSize: true,
          sampleSources: true,
          sampleFrom: true,
          sampleTo: true,
          skills: {
            // Вага задає порядок навичок з однаковою або невідомою частотою.
            orderBy: [
              { marketShare: { sort: 'desc', nulls: 'last' } },
              { weight: 'desc' },
              { skillId: 'asc' },
            ],
            select: {
              skillId: true,
              marketShare: true,
              weight: true,
              skill: { select: { key: true, name: true } },
            },
          },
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
                  skill: { select: { key: true, name: true } },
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

  const { profession, level, skills, topics, sampleFrom, sampleTo } = roadmap.profile;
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
      skillKey: topic.skill.key,
      skillId: topic.skillId,
      skillWeight,
      requiredLevel,
      confirmedLevel: confirmedLevels.get(topicId) ?? null,
      prerequisiteIds: topic.prerequisites.map(({ prerequisiteId }) => prerequisiteId),
    };
  });
  return {
    profession,
    level,
    /** Вибірка, за якою зафіксовано частоти й ваги профілю; поточна аналітика може відрізнятися. */
    sample: {
      size: roadmap.profile.sampleSize ?? 0,
      minSize: MIN_SAMPLE_SIZE,
      sources: roadmap.profile.sampleSources,
      period:
        sampleFrom && sampleTo ? { from: toMonth(sampleFrom), to: toMonth(sampleTo) } : null,
    },
    /** Навички цілі за спаданням зафіксованої частоти D; null — частота невідома. */
    skills: skills.map(({ skill, marketShare }) => ({ ...skill, marketShare })),
    ...assessSkillGap(requirements),
  };
}

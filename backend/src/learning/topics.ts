import type { StartSignal } from '../diagnostics/start-check.js';
import { loadStartResults } from '../diagnostics/start-results.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type {
  MaterialType,
  RoadmapStepStatus,
  RoadmapStepType,
} from '../generated/prisma/enums.js';
import { loadSkillGap } from '../skill-gap/load-skill-gap.js';

export interface LearningTopic {
  key: string;
  name: string;
  skill: string;
  step: {
    type: RoadmapStepType;
    status: RoadmapStepStatus;
    /** Попередній висновок стартової перевірки, як і в кроці карти. */
    signal: StartSignal | null;
    deferredBy: string | null;
  };
  requiredLevel: number;
  confirmedLevel: number | null;
  /** Статті, далі зовнішні посилання. */
  materials: {
    key: string;
    type: MaterialType;
    title: string;
    /** Текст статті; null для зовнішнього посилання. */
    body: string | null;
    url: string;
  }[];
}

/** Тема з поточної Roadmap користувача; null, якщо кроку з цієї теми в ній немає. */
export async function findLearningTopic(
  prisma: PrismaClient,
  userId: number,
  key: string,
): Promise<LearningTopic | null> {
  const step = await prisma.roadmapStep.findFirst({
    where: { topic: { key }, roadmap: { userId, archivedAt: null } },
    include: {
      topic: {
        include: {
          skill: true,
          materials: {
            orderBy: [{ type: 'asc' }, { id: 'asc' }],
            select: { key: true, type: true, title: true, body: true, url: true },
          },
        },
      },
    },
  });
  if (!step) return null;

  const { topic, topicId, type, status, targetLevel } = step;
  const goalTopics = (await loadSkillGap(prisma, userId))?.topics ?? [];
  const goalTopic = (id: number | null | undefined) =>
    goalTopics.find((item) => item.topicId === id);
  const start = (await loadStartResults(prisma, userId, goalTopics)).results.get(topicId);
  return {
    key: topic.key,
    name: topic.name,
    skill: topic.skill.name,
    step: {
      type,
      status,
      signal: start?.signal ?? null,
      deferredBy: goalTopic(start?.deferredBy)?.name ?? null,
    },
    requiredLevel: targetLevel,
    confirmedLevel: goalTopic(topicId)?.confirmedLevel ?? null,
    materials: topic.materials,
  };
}

import { loadConfirmedLevels } from '../diagnostics/confirmed-levels.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type {
  MaterialType,
  RoadmapStepStatus,
  RoadmapStepType,
} from '../generated/prisma/enums.js';

export interface LearningTopic {
  key: string;
  name: string;
  skill: string;
  step: { type: RoadmapStepType; status: RoadmapStepStatus };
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
  return {
    key: topic.key,
    name: topic.name,
    skill: topic.skill.name,
    step: { type, status },
    requiredLevel: targetLevel,
    confirmedLevel: (await loadConfirmedLevels(prisma, userId)).get(topicId) ?? null,
    materials: topic.materials,
  };
}

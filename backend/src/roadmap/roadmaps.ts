import { lockUser } from '../auth/users.js';
import { findCurrentGoal, type CareerGoal } from '../career/goals.js';
import type { StartSignal } from '../diagnostics/start-check.js';
import {
  findStartCheck,
  loadStartResults,
  type StartSummary,
} from '../diagnostics/start-results.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { RoadmapStepStatus, RoadmapStepType } from '../generated/prisma/enums.js';
import { HttpError } from '../http.js';
import { loadSkillGap } from '../skill-gap/load-skill-gap.js';
import { planSteps } from './plan-steps.js';

type Tx = Prisma.TransactionClient;

export interface RoadmapView {
  profession: CareerGoal['profession'];
  level: CareerGoal['level'];
  /** NOT_GENERATED — ціль обрано, але плану ще немає. */
  status: 'NOT_GENERATED' | 'ACTIVE' | 'COMPLETED';
  /** Чи пройдено стартову перевірку або оцінено початкову тему: без цього план не сформувати. */
  canGenerate: boolean;
  /** Стартова перевірка цілі; null — ще не починали. */
  startCheck: StartSummary | null;
  generatedAt: Date | null;
  completedAt: Date | null;
  /** Незавершені кроки в рекомендованому порядку, далі завершені. */
  steps: {
    topic: { key: string; name: string; skill: string };
    type: RoadmapStepType;
    status: RoadmapStepStatus;
    targetLevel: number;
    confirmedLevel: number | null;
    /** Попередній висновок стартової перевірки; null — його немає або рівень уже підтверджено. */
    signal: StartSignal | null;
    /** Для DEFERRED — назва теми, завдяки якій перевірку відкладено. */
    deferredBy: string | null;
    /** Назви тем з незавершеними кроками, після яких варто починати це навчання. */
    prerequisites: string[];
    priority: number;
    /** Місце серед незавершених кроків, від 1; null — крок завершено. */
    position: number | null;
    completedAt: Date | null;
  }[];
}

const isCurrent = (userId: number) => ({ userId, archivedAt: null });

/**
 * Поточна Roadmap користувача; null, якщо ціль не обрано. Усі читання бачать один стан БД,
 * навіть якщо ціль або план саме змінюються.
 */
export function findRoadmap(prisma: PrismaClient, userId: number): Promise<RoadmapView | null> {
  return prisma.$transaction((tx) => readRoadmap(tx, userId), {
    isolationLevel: 'RepeatableRead',
  });
}

async function readRoadmap(prisma: Tx, userId: number): Promise<RoadmapView | null> {
  const goal = await findCurrentGoal(prisma, userId);
  const roadmap = await prisma.roadmap.findFirst({
    where: isCurrent(userId),
    select: {
      generatedAt: true,
      completedAt: true,
      steps: {
        orderBy: [
          { position: { sort: 'asc', nulls: 'last' } },
          { completedAt: 'asc' },
          { topicId: 'asc' },
        ],
        include: {
          topic: {
            select: {
              key: true,
              name: true,
              skill: { select: { name: true } },
              prerequisites: { select: { prerequisiteId: true } },
            },
          },
        },
      },
    },
  });
  if (!goal || !roadmap) return null;

  const { topics } = (await loadSkillGap(prisma, userId))!;
  const topicById = new Map(topics.map((topic) => [topic.topicId, topic]));
  const { summary, results } = await loadStartResults(prisma, userId, topics);
  const signalOf = (topicId: number) => results.get(topicId)?.signal ?? null;
  const { generatedAt, completedAt, steps } = roadmap;
  const pending = steps.filter(({ status }) => status === 'PENDING');
  /** Передумова, яку, схоже, вже знають, іншим темам не заважає. */
  const isPostponed = (topicId: number) => ['GOOD', 'DEFERRED'].includes(signalOf(topicId) ?? '');
  /** Ті самі активні залежності, що й в ALG-04, у порядку плану. */
  const activePrerequisites = ({ type, status, topic, topicId }: (typeof steps)[number]) =>
    (type === 'LEARNING' || signalOf(topicId) === 'WAITING') && status === 'PENDING'
      ? pending
          .filter(
            (step) =>
              !isPostponed(step.topicId) &&
              topic.prerequisites.some(({ prerequisiteId }) => prerequisiteId === step.topicId),
          )
          .map((step) => step.topic.name)
      : [];
  return {
    profession: goal.profession,
    level: goal.level,
    status: !generatedAt ? 'NOT_GENERATED' : completedAt ? 'COMPLETED' : 'ACTIVE',
    canGenerate: hasAssessedInitialTopic(goal) || summary?.status === 'COMPLETED',
    startCheck: summary,
    generatedAt,
    completedAt,
    steps: steps.map((step) => ({
      topic: { key: step.topic.key, name: step.topic.name, skill: step.topic.skill.name },
      type: step.type,
      status: step.status,
      targetLevel: step.targetLevel,
      confirmedLevel: topicById.get(step.topicId)?.confirmedLevel ?? null,
      signal: signalOf(step.topicId),
      deferredBy: topicById.get(results.get(step.topicId)?.deferredBy ?? 0)?.name ?? null,
      prerequisites: activePrerequisites(step),
      priority: step.priority,
      position: step.position,
      completedAt: step.completedAt,
    })),
  };
}

function hasAssessedInitialTopic({ initialTopics }: CareerGoal): boolean {
  return initialTopics.some(({ confirmedLevel }) => confirmedLevel !== null);
}

/**
 * Формує план поточної цілі. Якщо його вже сформовано, лише перебудовує
 * за актуальними рівнями, тому повторний запит безпечний.
 */
export function generateRoadmap(prisma: PrismaClient, userId: number): Promise<RoadmapView> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const goal = await findCurrentGoal(tx, userId);
    if (!goal) throw new HttpError(409, 'GOAL_REQUIRED', 'Спершу оберіть професійну ціль');
    const isChecked = (await findStartCheck(tx, userId))?.status === 'COMPLETED';
    if (!isChecked && !hasAssessedInitialTopic(goal)) {
      throw new HttpError(409, 'DIAGNOSTICS_REQUIRED', 'Спершу пройдіть стартову перевірку');
    }
    await tx.roadmap.updateMany({
      where: { ...isCurrent(userId), generatedAt: null },
      data: { generatedAt: new Date() },
    });
    await rebuildRoadmap(tx, userId);
    return (await readRoadmap(tx, userId))!;
  });
}

/**
 * Приводить сформований план у відповідність до підтверджених рівнів (ALG-03 і ALG-04)
 * та попередніх висновків стартової перевірки (ALG-05).
 * Викликається в транзакції з lockUser. Поки плану немає, нічого не робить;
 * архівовані плани не змінює.
 */
export async function rebuildRoadmap(tx: Tx, userId: number): Promise<void> {
  const roadmap = await tx.roadmap.findFirst({
    where: { ...isCurrent(userId), generatedAt: { not: null } },
    select: { id: true, completedAt: true },
  });
  const skillGap = roadmap && (await loadSkillGap(tx, userId));
  if (!skillGap) return;

  const now = new Date();
  const roadmapId = roadmap.id;
  const { results } = await loadStartResults(tx, userId, skillGap.topics);
  const planned = planSteps(skillGap.topics, results);

  // На тему припадає один крок: він змінює тип, завершується або відкривається знову.
  for (const [index, { topicId, type, requiredLevel, effectivePriority }] of planned.entries()) {
    const step = {
      type,
      targetLevel: requiredLevel,
      priority: effectivePriority,
      position: index + 1,
      status: 'PENDING' as const,
      completedAt: null,
    };
    await tx.roadmapStep.upsert({
      where: { roadmapId_topicId: { roadmapId, topicId } },
      create: { roadmapId, topicId, ...step },
      update: step,
    });
  }
  // Незавершений крок, який більше не потрібен, означає виконану вимогу.
  await tx.roadmapStep.updateMany({
    where: {
      roadmapId,
      status: 'PENDING',
      topicId: { notIn: planned.map(({ topicId }) => topicId) },
    },
    data: { status: 'COMPLETED', completedAt: now, position: null },
  });
  await tx.roadmap.update({
    where: { id: roadmapId },
    data: { completedAt: planned.length > 0 ? null : (roadmap.completedAt ?? now) },
  });
}

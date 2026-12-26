import { lockUser } from '../auth/users.js';
import { isAnswerCorrect, isSelectionValid } from '../content/check-answer.js';
import type { Prisma, PrismaClient, StartCheck } from '../generated/prisma/client.js';
import type { StartCheckStatus } from '../generated/prisma/enums.js';
import { HttpError } from '../http.js';
import { rebuildRoadmap } from '../roadmap/roadmaps.js';
import { loadSkillGap } from '../skill-gap/load-skill-gap.js';
import {
  findNotStudied,
  maxStartQuestions,
  nextStartTopic,
  QUESTIONS_PER_TOPIC,
} from './start-check.js';
import { evidenceOf, findStartCheck, startItemsOf, type StartItem } from './start-results.js';

type Tx = Prisma.TransactionClient;
type SkillGap = NonNullable<Awaited<ReturnType<typeof loadSkillGap>>>;

/** Перевірка для клієнта: без ключів і правильності відповідей. */
export interface StartCheckView {
  status: StartCheckStatus;
  answeredCount: number;
  maxQuestions: number;
  /** Чи є вже з чого скласти карту, якщо завершити зараз. */
  canFinish: boolean;
  /** null — перевірку завершено. */
  question:
    (Pick<StartItem, 'format' | 'prompt' | 'options'> & { id: number; topic: string }) | null;
}

const toJson = (items: StartItem[]) => items as unknown as Prisma.InputJsonValue;

const canFinish = (check: Pick<StartCheck, 'items' | 'notStudied'>) =>
  check.notStudied.length > 0 || evidenceOf(check).answers.length >= QUESTIONS_PER_TOPIC;

function toView(check: StartCheck, { topics }: SkillGap): StartCheckView {
  const items = startItemsOf(check);
  const current = check.status === 'ACTIVE' ? items.at(-1) : undefined;
  return {
    status: check.status,
    answeredCount: items.filter(({ selected }) => selected !== null).length,
    maxQuestions: maxStartQuestions(topics, evidenceOf(check)),
    canFinish: check.status === 'ACTIVE' && canFinish(check),
    question: current
      ? {
          id: current.questionId,
          topic: topics.find(({ topicId }) => topicId === current.topicId)!.name,
          format: current.format,
          prompt: current.prompt,
          options: current.options,
        }
      : null,
  };
}

/** Наступне питання за попередніми відповідями; null — питати більше нічого. */
async function nextItem(
  tx: Tx,
  userId: number,
  { topics }: SkillGap,
  check: Pick<StartCheck, 'items' | 'notStudied'>,
): Promise<StartItem | null> {
  const questions = await tx.question.findMany({
    where: {
      purpose: 'DIAGNOSTIC',
      active: true,
      OR: topics.map(({ topicId, requiredLevel }) => ({ topicId, difficulty: requiredLevel })),
    },
    orderBy: { id: 'asc' },
  });
  const asked = new Set(startItemsOf(check).map(({ questionId }) => questionId));
  const countOf = (id: number) => questions.filter(({ topicId }) => topicId === id).length;
  const available = new Set(
    topics.map(({ topicId }) => topicId).filter((id) => countOf(id) >= QUESTIONS_PER_TOPIC),
  );
  const topicId = nextStartTopic(topics, evidenceOf(check), available);
  if (topicId === null) return null;

  // Питання, яких користувач ще не бачив у повних перевірках теми, ідуть першими.
  const attempts = await tx.testAttempt.findMany({
    where: { userId, topicId },
    select: { items: true },
  });
  const seen = new Set(
    attempts.flatMap(({ items }) => items as unknown as StartItem[]).map((item) => item.questionId),
  );
  const pool = questions.filter((item) => item.topicId === topicId && !asked.has(item.id));
  const question = pool.find(({ id }) => !seen.has(id)) ?? pool[0];
  return question
    ? {
        topicId,
        questionId: question.id,
        difficulty: question.difficulty,
        format: question.format,
        prompt: question.prompt,
        options: question.options as unknown as StartItem['options'],
        correct: question.correct,
        selected: null,
        isCorrect: null,
      }
    : null;
}

/** Показує наступне питання, а якщо їх немає — завершує перевірку. */
async function advance(tx: Tx, skillGap: SkillGap, check: StartCheck): Promise<StartCheck> {
  const item = await nextItem(tx, check.userId, skillGap, check);
  if (!item) return complete(tx, check);
  return tx.startCheck.update({
    where: { id: check.id },
    data: { items: toJson([...startItemsOf(check), item]), notStudied: check.notStudied },
  });
}

/** Завершення одразу формує карту: окремої дії для цього не потрібно. */
async function complete(tx: Tx, check: StartCheck): Promise<StartCheck> {
  const now = new Date();
  const answered = startItemsOf(check).filter(({ selected }) => selected !== null);
  const completed = await tx.startCheck.update({
    where: { id: check.id },
    data: {
      status: 'COMPLETED',
      finishedAt: now,
      items: toJson(answered),
      notStudied: check.notStudied,
    },
  });
  await tx.roadmap.updateMany({
    where: { userId: check.userId, archivedAt: null, generatedAt: null },
    data: { generatedAt: now },
  });
  await rebuildRoadmap(tx, check.userId);
  return completed;
}

/** Зміни перевірки одного користувача виконуються по черзі, разом із повними перевірками тем. */
function change(
  prisma: PrismaClient,
  userId: number,
  run: (tx: Tx, skillGap: SkillGap) => Promise<StartCheck>,
): Promise<StartCheckView> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const skillGap = await loadSkillGap(tx, userId);
    if (!skillGap) throw new HttpError(409, 'GOAL_REQUIRED', 'Спершу оберіть професійну ціль');
    return toView(await run(tx, skillGap), skillGap);
  });
}

async function requireActive(tx: Tx, userId: number): Promise<StartCheck> {
  const check = await findStartCheck(tx, userId);
  if (check?.status !== 'ACTIVE') {
    throw new HttpError(409, 'START_CHECK_FINISHED', 'Стартову перевірку вже завершено');
  }
  return check;
}

/** Повторно надісланий запит не має стосуватися вже наступного питання. */
function requireCurrent(check: StartCheck, questionId: number): StartItem {
  const current = startItemsOf(check).at(-1)!;
  if (current.questionId !== questionId) {
    throw new HttpError(409, 'QUESTION_CHANGED', 'На це питання вже надано відповідь');
  }
  return current;
}

export async function readStartCheck(
  prisma: PrismaClient,
  userId: number,
): Promise<StartCheckView | null> {
  const [skillGap, check] = [
    await loadSkillGap(prisma, userId),
    await findStartCheck(prisma, userId),
  ];
  return skillGap && check && toView(check, skillGap);
}

/** Починає перевірку поточної цілі або повертає вже розпочату. studied — теми, які вже вивчали. */
export function beginStartCheck(
  prisma: PrismaClient,
  userId: number,
  studied: readonly string[],
): Promise<StartCheckView> {
  return change(prisma, userId, async (tx, skillGap) => {
    const existing = await findStartCheck(tx, userId);
    if (existing) return requireActive(tx, userId);

    const ids = new Map(skillGap.topics.map(({ key, topicId }) => [key, topicId]));
    if (studied.some((key) => !ids.has(key))) {
      throw new HttpError(400, 'TOPIC_NOT_AVAILABLE', 'Тема не входить до вашої поточної цілі');
    }
    const { profileId } = await tx.roadmap.findFirstOrThrow({
      where: { userId, archivedAt: null },
      select: { profileId: true },
    });
    const check = await tx.startCheck.create({
      data: {
        userId,
        profileId,
        items: [],
        notStudied: findNotStudied(skillGap.topics, new Set(studied.map((key) => ids.get(key)!))),
      },
    });
    return advance(tx, skillGap, check);
  });
}

export function answerStartQuestion(
  prisma: PrismaClient,
  userId: number,
  { questionId, selected }: { questionId: number; selected: string[] },
): Promise<StartCheckView> {
  return change(prisma, userId, async (tx, skillGap) => {
    const check = await requireActive(tx, userId);
    const current = requireCurrent(check, questionId);
    if (!isSelectionValid(current, selected)) {
      throw new HttpError(400, 'INVALID_ANSWER', 'Некоректна відповідь');
    }
    const items = [
      ...startItemsOf(check).slice(0, -1),
      { ...current, selected, isCorrect: isAnswerCorrect(current.correct, selected) },
    ];
    return advance(tx, skillGap, { ...check, items: items as unknown as StartCheck['items'] });
  });
}

/** «Не вивчав»: поточне питання знімаємо, тему позначаємо, далі йде інша. */
export function skipStartTopic(
  prisma: PrismaClient,
  userId: number,
  questionId: number,
): Promise<StartCheckView> {
  return change(prisma, userId, async (tx, skillGap) => {
    const check = await requireActive(tx, userId);
    const { topicId } = requireCurrent(check, questionId);
    return advance(tx, skillGap, {
      ...check,
      items: startItemsOf(check).slice(0, -1) as unknown as StartCheck['items'],
      notStudied: [...check.notStudied, topicId],
    });
  });
}

/** Завершує раніше: теми, до яких не дійшли, лишаються неоціненими. */
export function finishStartCheck(prisma: PrismaClient, userId: number): Promise<StartCheckView> {
  return change(prisma, userId, async (tx) => {
    const check = await requireActive(tx, userId);
    if (!canFinish(check)) {
      throw new HttpError(
        409,
        'START_CHECK_EMPTY',
        'Дайте відповідь хоча б на питання однієї теми',
      );
    }
    return complete(tx, check);
  });
}

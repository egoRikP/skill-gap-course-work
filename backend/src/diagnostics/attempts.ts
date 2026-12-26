import { lockUser } from '../auth/users.js';
import { isAnswerCorrect, isSelectionValid } from '../content/check-answer.js';
import { loadQuestionPool } from '../content/question-bank.js';
import type { Prisma, PrismaClient, TestAttempt } from '../generated/prisma/client.js';
import type { AttemptStatus, QuestionFormat } from '../generated/prisma/enums.js';
import { HttpError } from '../http.js';
import { rebuildRoadmap } from '../roadmap/roadmaps.js';
import { nextDiagnosticStep, type ConfirmedLevel } from './adaptive-test.js';
import { loadConfirmedLevels } from './confirmed-levels.js';
import { startItemsOf } from './start-results.js';

type Tx = Prisma.TransactionClient;

/**
 * Питання спроби разом із відповіддю. Це копія, тому подальший імпорт
 * не змінює ні показаного питання, ні історії.
 */
export interface AttemptItem {
  questionId: number;
  difficulty: number;
  format: QuestionFormat;
  prompt: string;
  options: { key: string; text: string }[];
  correct: string[];
  /** null — поточне питання, відповіді ще немає; [] — «Не знаю». */
  selected: string[] | null;
  isCorrect: boolean | null;
}

/** Спроба для клієнта: без ключів, складності та правильності відповідей. */
export interface AttemptView {
  id: number;
  topic: { key: string; name: string };
  /** Рівень, потрібний для поточної цілі; null, якщо тема до неї не входить. */
  requiredLevel: number | null;
  status: AttemptStatus;
  answeredCount: number;
  /** Поточне питання; null, якщо спробу завершено або перервано. */
  question: (Pick<AttemptItem, 'format' | 'prompt' | 'options'> & { id: number }) | null;
  /** Підтверджений рівень; null, якщо спроба не дала оцінки. */
  level: number | null;
  /** Рівень, підтверджений до цієї спроби; null, якщо тему ще не оцінювали або спробу перервано. */
  previousLevel: number | null;
}

/** Тема разом із вимогою поточної цілі користувача. */
const withTopic = (userId: number) =>
  ({
    topic: {
      select: {
        key: true,
        name: true,
        profiles: {
          where: { profile: { roadmaps: { some: { userId, archivedAt: null } } } },
          select: { requiredLevel: true },
        },
      },
    },
  }) as const;
type AttemptRow = TestAttempt & {
  topic: { key: string; name: string; profiles: { requiredLevel: number }[] };
};

/** Після зміни цілі незавершена спроба може лишитися з теми, якої в новій цілі немає. */
const isInCurrentGoal = ({ topic }: AttemptRow) => topic.profiles.length > 0;

// items записує лише цей модуль, тому структура відома.
const itemsOf = (attempt: Pick<TestAttempt, 'items'>) => attempt.items as unknown as AttemptItem[];
const toJson = (items: AttemptItem[]) => items as unknown as Prisma.InputJsonValue;

function toView(attempt: AttemptRow, previousLevel: number | null = null): AttemptView {
  const items = itemsOf(attempt);
  const current = attempt.status === 'ACTIVE' ? items.at(-1) : undefined;
  return {
    id: attempt.id,
    topic: { key: attempt.topic.key, name: attempt.topic.name },
    requiredLevel: attempt.topic.profiles[0]?.requiredLevel ?? null,
    status: attempt.status,
    answeredCount: items.filter(({ selected }) => selected !== null).length,
    question: current
      ? {
          id: current.questionId,
          format: current.format,
          prompt: current.prompt,
          options: current.options,
        }
      : null,
    level: attempt.level,
    previousLevel,
  };
}

/** Незавершена спроба разом із рівнем, який вона може змінити. */
async function toActiveView(db: PrismaClient | Tx, attempt: AttemptRow): Promise<AttemptView> {
  const levels = await loadConfirmedLevels(db, attempt.userId);
  return toView(attempt, levels.get(attempt.topicId) ?? null);
}

/** Наступний крок за відповідями спроби; питання, яких користувач ще не бачив, ідуть першими. */
async function nextStep(tx: Tx, userId: number, topicId: number, items: AttemptItem[]) {
  const attempts = await tx.testAttempt.findMany({
    where: { userId, topicId },
    select: { items: true },
  });
  // Питання стартової перевірки користувач теж уже бачив.
  const startChecks = await tx.startCheck.findMany({ where: { userId }, select: { items: true } });
  const seen = new Set(
    [...attempts.flatMap(itemsOf), ...startChecks.flatMap(startItemsOf)].map(
      ({ questionId }) => questionId,
    ),
  );
  const pool = await loadQuestionPool(tx, topicId, 'DIAGNOSTIC');

  return nextDiagnosticStep(
    [...pool.filter(({ id }) => !seen.has(id)), ...pool.filter(({ id }) => seen.has(id))],
    items.map(({ questionId, isCorrect }) => ({ questionId, isCorrect: isCorrect === true })),
  );
}

type PoolQuestion = Awaited<ReturnType<typeof loadQuestionPool>>[number];

const toItem = (question: PoolQuestion): AttemptItem => ({
  questionId: question.id,
  difficulty: question.difficulty,
  format: question.format,
  prompt: question.prompt,
  options: question.options as unknown as AttemptItem['options'],
  correct: question.correct,
  selected: null,
  isCorrect: null,
});

async function createAttempt(tx: Tx, userId: number, topicId: number): Promise<AttemptView> {
  const step = await nextStep(tx, userId, topicId, []);
  if (step.status !== 'question') {
    throw new HttpError(409, 'QUESTIONS_UNAVAILABLE', 'Для цієї теми бракує питань');
  }
  const attempt = await tx.testAttempt.create({
    data: { userId, topicId, items: toJson([toItem(step.question)]) },
    include: withTopic(userId),
  });
  return toActiveView(tx, attempt);
}

/** Спроба користувача, яку ще можна змінити; чужа виглядає як неіснуюча. */
async function requireActiveAttempt(tx: Tx, userId: number, id: number): Promise<AttemptRow> {
  const attempt = await tx.testAttempt.findFirst({
    where: { id, userId },
    include: withTopic(userId),
  });
  if (!attempt) throw new HttpError(404, 'ATTEMPT_NOT_FOUND', 'Спробу не знайдено');
  if (attempt.status !== 'ACTIVE') {
    throw new HttpError(409, 'ATTEMPT_FINISHED', 'Цю спробу вже завершено');
  }
  return attempt;
}

/**
 * Єдине місце, де спроба підтверджує рівень. Викликається для активної спроби
 * в транзакції з блокуванням користувача, тому застосовується один раз.
 * Разом із рівнем оновлює вже сформовану Roadmap: або зберігається все, або нічого.
 */
async function completeAttempt(
  tx: Tx,
  { id, userId }: AttemptRow,
  items: AttemptItem[],
  level: ConfirmedLevel,
) {
  const completed = await tx.testAttempt.update({
    where: { id },
    data: { status: 'COMPLETED', level, finishedAt: new Date(), items: toJson(items) },
    include: withTopic(userId),
  });
  await rebuildRoadmap(tx, userId);
  return completed;
}

/** Перервана спроба рівня не має й попереднього не змінює. */
function abort(tx: Tx, attempt: AttemptRow, items = itemsOf(attempt)) {
  return tx.testAttempt.update({
    where: { id: attempt.id },
    data: { status: 'ABORTED', finishedAt: new Date(), items: toJson(items) },
    include: withTopic(attempt.userId),
  });
}

/** Зміни спроб одного користувача виконуються по черзі. */
function changeAttempts<T>(
  prisma: PrismaClient,
  userId: number,
  change: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    return change(tx);
  });
}

/** Незавершена спроба з теми поточної цілі. */
export async function findActiveAttempt(
  prisma: PrismaClient,
  userId: number,
): Promise<AttemptView | null> {
  const attempt = await prisma.testAttempt.findFirst({
    where: { userId, status: 'ACTIVE' },
    include: withTopic(userId),
  });
  return attempt && isInCurrentGoal(attempt) ? toActiveView(prisma, attempt) : null;
}

/**
 * Починає діагностику теми поточної цілі або повертає вже розпочату спробу з цієї теми.
 * Спробу з теми поза ціллю перериває: завершити її з карти вже не можна.
 */
export function startAttempt(
  prisma: PrismaClient,
  userId: number,
  topicKey: string,
): Promise<AttemptView> {
  return changeAttempts(prisma, userId, async (tx) => {
    const active = await tx.testAttempt.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: withTopic(userId),
    });
    if (active && isInCurrentGoal(active)) {
      if (active.topic.key === topicKey) return toActiveView(tx, active);
      throw new HttpError(
        409,
        'ACTIVE_ATTEMPT_EXISTS',
        `Спершу завершіть або перервіть перевірку теми «${active.topic.name}»`,
      );
    }

    const topic = await tx.topic.findFirst({
      where: {
        key: topicKey,
        profiles: { some: { profile: { roadmaps: { some: { userId, archivedAt: null } } } } },
      },
      select: { id: true },
    });
    if (!topic) {
      throw new HttpError(404, 'TOPIC_NOT_AVAILABLE', 'Ця тема не входить до вашої поточної цілі');
    }
    if (active) await abort(tx, active);
    return createAttempt(tx, userId, topic.id);
  });
}

export function answerQuestion(
  prisma: PrismaClient,
  userId: number,
  attemptId: number,
  { questionId, selected }: { questionId: number; selected: string[] },
): Promise<AttemptView> {
  return changeAttempts(prisma, userId, async (tx) => {
    const attempt = await requireActiveAttempt(tx, userId, attemptId);
    const items = itemsOf(attempt);
    const current = items.at(-1)!;

    // Повторно надіслана відповідь не має зарахуватися наступному питанню.
    if (current.questionId !== questionId) {
      throw new HttpError(409, 'QUESTION_CHANGED', 'На це питання вже надано відповідь');
    }
    if (!isSelectionValid(current, selected)) {
      throw new HttpError(400, 'INVALID_ANSWER', 'Некоректна відповідь');
    }

    const answered = [
      ...items.slice(0, -1),
      { ...current, selected, isCorrect: isAnswerCorrect(current.correct, selected) },
    ];
    const step = await nextStep(tx, userId, attempt.topicId, answered);
    switch (step.status) {
      case 'completed': {
        const previous = (await loadConfirmedLevels(tx, userId)).get(attempt.topicId) ?? null;
        return toView(await completeAttempt(tx, attempt, answered, step.level), previous);
      }
      case 'insufficient':
        return toView(await abort(tx, attempt, answered));
      case 'question':
        return toActiveView(
          tx,
          await tx.testAttempt.update({
            where: { id: attempt.id },
            data: { items: toJson([...answered, toItem(step.question)]) },
            include: withTopic(userId),
          }),
        );
    }
  });
}

export function abortAttempt(
  prisma: PrismaClient,
  userId: number,
  attemptId: number,
): Promise<AttemptView> {
  return changeAttempts(prisma, userId, async (tx) =>
    toView(await abort(tx, await requireActiveAttempt(tx, userId, attemptId))),
  );
}

/** Перериває спробу й одразу починає нову з тієї самої теми. */
export function restartAttempt(
  prisma: PrismaClient,
  userId: number,
  attemptId: number,
): Promise<AttemptView> {
  return changeAttempts(prisma, userId, async (tx) => {
    const attempt = await requireActiveAttempt(tx, userId, attemptId);
    await abort(tx, attempt);
    return createAttempt(tx, userId, attempt.topicId);
  });
}

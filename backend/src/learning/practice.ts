import { isAnswerCorrect, isSelectionValid } from '../content/check-answer.js';
import { loadQuestionPool } from '../content/question-bank.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { QuestionFormat } from '../generated/prisma/enums.js';
import { HttpError } from '../http.js';

/** Питання до перевірки: без ключів і пояснення. */
export interface PracticeQuestion {
  id: number;
  format: QuestionFormat;
  prompt: string;
  options: { key: string; text: string }[];
}

export interface PracticeResult {
  correctCount: number;
  total: number;
  questions: (PracticeQuestion & {
    /** Порожній — питання пропущено. */
    selected: string[];
    correct: string[];
    isCorrect: boolean;
    explanation: string | null;
    source: string;
  })[];
}

/** Практичні питання теми з поточної Roadmap; null, якщо кроку з цієї теми в ній немає. */
async function loadPractice(prisma: PrismaClient, userId: number, topicKey: string) {
  const topic = await prisma.topic.findFirst({
    where: {
      key: topicKey,
      steps: { some: { roadmap: { userId, archivedAt: null } } },
    },
    select: { id: true, key: true, name: true },
  });
  if (!topic) return null;
  const pool = await loadQuestionPool(prisma, topic.id, 'PRACTICE');
  return {
    topic: { key: topic.key, name: topic.name },
    pool: pool.map((question) => ({
      ...question,
      options: question.options as unknown as PracticeQuestion['options'],
    })),
  };
}

const toView = ({ id, format, prompt, options }: PracticeQuestion): PracticeQuestion => ({
  id,
  format,
  prompt,
  options,
});

export async function findPractice(prisma: PrismaClient, userId: number, topicKey: string) {
  const practice = await loadPractice(prisma, userId, topicKey);
  return practice && { topic: practice.topic, questions: practice.pool.map(toView) };
}

/**
 * Перевіряє практичний тест. Питання без відповіді вважається пропущеним.
 * Нічого не зберігає: практика не змінює ні рівня, ні Roadmap.
 */
export async function checkPractice(
  prisma: PrismaClient,
  userId: number,
  topicKey: string,
  answers: { questionId: number; selected: string[] }[],
): Promise<PracticeResult> {
  const practice = await loadPractice(prisma, userId, topicKey);
  if (!practice) throw new HttpError(404, 'TOPIC_NOT_AVAILABLE', 'Цієї теми немає у вашій Roadmap');

  const { pool } = practice;
  const selections = new Map(answers.map(({ questionId, selected }) => [questionId, selected]));
  const poolIds = new Set(pool.map(({ id }) => id));
  if (pool.length === 0 || [...selections.keys()].some((id) => !poolIds.has(id))) {
    throw new HttpError(409, 'PRACTICE_CHANGED', 'Питання оновилися. Почніть практику знову');
  }
  if (
    selections.size < answers.length ||
    pool.some((question) => !isSelectionValid(question, selections.get(question.id) ?? []))
  ) {
    throw new HttpError(400, 'INVALID_ANSWER', 'Некоректна відповідь');
  }

  const questions = pool.map((question) => {
    const selected = selections.get(question.id) ?? [];
    return {
      ...toView(question),
      selected,
      correct: question.correct,
      isCorrect: isAnswerCorrect(question.correct, selected),
      explanation: question.explanation,
      source: question.source,
    };
  });
  return {
    correctCount: questions.filter(({ isCorrect }) => isCorrect).length,
    total: questions.length,
    questions,
  };
}

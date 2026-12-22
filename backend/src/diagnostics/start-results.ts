import type { Prisma, PrismaClient, StartCheck } from '../generated/prisma/client.js';
import type { QuestionFormat, StartCheckStatus } from '../generated/prisma/enums.js';
import {
  evaluateStartCheck,
  type StartEvidence,
  type StartResult,
  type StartTopic,
} from './start-check.js';

type Db = PrismaClient | Prisma.TransactionClient;

/** Копія показаного питання разом із відповіддю, як і в повній перевірці теми. */
export interface StartItem {
  topicId: number;
  questionId: number;
  difficulty: number;
  format: QuestionFormat;
  prompt: string;
  options: { key: string; text: string }[];
  correct: string[];
  /** null — поточне питання; [] — «Не знаю». */
  selected: string[] | null;
  isCorrect: boolean | null;
}

// items записує лише start-checks.ts, тому структура відома.
export const startItemsOf = (check: Pick<StartCheck, 'items'>) =>
  check.items as unknown as StartItem[];

export function evidenceOf(check: Pick<StartCheck, 'items' | 'notStudied'>): StartEvidence {
  return {
    answers: startItemsOf(check)
      .filter(({ selected }) => selected !== null)
      .map(({ topicId, isCorrect }) => ({ topicId, isCorrect: isCorrect === true })),
    notStudied: new Set(check.notStudied),
  };
}

/** Стартова перевірка профілю поточної цілі; null, якщо її не починали. */
export function findStartCheck(prisma: Db, userId: number): Promise<StartCheck | null> {
  return prisma.startCheck.findFirst({
    where: { userId, profile: { roadmaps: { some: { userId, archivedAt: null } } } },
  });
}

export interface StartSummary {
  status: StartCheckStatus;
  /** Скільки тем охопили питання. */
  checkedTopics: number;
}

/** Стан перевірки та висновки за темами; до її завершення висновків немає. */
export async function loadStartResults(
  prisma: Db,
  userId: number,
  topics: readonly StartTopic[],
): Promise<{ summary: StartSummary | null; results: Map<number, StartResult> }> {
  const check = await findStartCheck(prisma, userId);
  if (!check) return { summary: null, results: new Map() };
  const evidence = evidenceOf(check);
  return {
    summary: {
      status: check.status,
      checkedTopics: new Set(evidence.answers.map(({ topicId }) => topicId)).size,
    },
    results: check.status === 'COMPLETED' ? evaluateStartCheck(topics, evidence) : new Map(),
  };
}

import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { QuestionPurpose } from '../generated/prisma/enums.js';
import type { Material, Question } from '../import/schemas.js';

const DIFFICULTIES = [1, 2, 3, 4, 5] as const;
const MIN_DIAGNOSTIC_PER_DIFFICULTY = 3;
const MIN_PRACTICE = 2;
const MIN_MATERIALS = 1;

export interface BankRequirement {
  list: 'questions' | 'materials';
  label: string;
  count: number;
  min: number;
}

/** Мінімум контенту теми Published-профілю та його фактична кількість. Рахуються лише активні питання. */
export function checkTopicBank(
  topic: string,
  questions: Iterable<Pick<Question, 'topic' | 'purpose' | 'difficulty' | 'active'>>,
  materials: Iterable<Pick<Material, 'topic'>>,
): BankRequirement[] {
  const active = [...questions].filter((q) => q.topic === topic && q.active);
  const diagnostic = active.filter((q) => q.purpose === 'DIAGNOSTIC');

  return [
    ...DIFFICULTIES.map((difficulty) => ({
      list: 'questions' as const,
      label: `діагностичні питання складності ${difficulty}`,
      count: diagnostic.filter((q) => q.difficulty === difficulty).length,
      min: MIN_DIAGNOSTIC_PER_DIFFICULTY,
    })),
    {
      list: 'questions',
      label: 'практичні питання',
      count: active.length - diagnostic.length,
      min: MIN_PRACTICE,
    },
    {
      list: 'materials',
      label: 'матеріали',
      count: [...materials].filter((material) => material.topic === topic).length,
      min: MIN_MATERIALS,
    },
  ];
}

/** Активні питання теми з одного пулу: діагностичні та практичні ніколи не змішуються. */
export function loadQuestionPool(
  prisma: PrismaClient | Prisma.TransactionClient,
  topicId: number,
  purpose: QuestionPurpose,
) {
  return prisma.question.findMany({
    where: { topicId, purpose, active: true },
    orderBy: { id: 'asc' },
  });
}

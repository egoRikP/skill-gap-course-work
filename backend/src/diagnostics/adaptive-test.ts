/** ALG-02: адаптивне визначення підтвердженого рівня знань теми. */

export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type ConfirmedLevel = 0 | Difficulty;

/** Стільки однакових результатів вирішують перевірку рівня; за змішаних потрібне третє питання. */
const MAJORITY = 2;
const START: Difficulty = 2;

type Transition = { check: Difficulty } | { level: ConfirmedLevel };

const TRANSITIONS: Record<Difficulty, { pass: Transition; fail: Transition }> = {
  1: { pass: { level: 1 }, fail: { level: 0 } },
  2: { pass: { check: 4 }, fail: { check: 1 } },
  3: { pass: { level: 3 }, fail: { level: 2 } },
  4: { pass: { check: 5 }, fail: { check: 3 } },
  5: { pass: { level: 5 }, fail: { level: 4 } },
};

export interface DiagnosticAnswer {
  questionId: number;
  isCorrect: boolean;
}

export type DiagnosticStep<Q> =
  | { status: 'question'; question: Q }
  | { status: 'completed'; level: ConfirmedLevel }
  /** Потрібної складності не лишилося: рівень невідомий (null), а не 0. */
  | { status: 'insufficient'; difficulty: Difficulty };

/**
 * Наступний крок спроби за всіма попередніми відповідями в порядку надання.
 * Питання потрібної складності береться перше за порядком pool, без повторів.
 */
export function nextDiagnosticStep<Q extends { id: number; difficulty: number }>(
  pool: readonly Q[],
  answers: readonly DiagnosticAnswer[],
): DiagnosticStep<Q> {
  let difficulty = START;
  let passed = 0;
  let failed = 0;

  for (const [index, { isCorrect }] of answers.entries()) {
    if (isCorrect) passed++;
    else failed++;
    if (passed < MAJORITY && failed < MAJORITY) continue;

    const transition = TRANSITIONS[difficulty][passed === MAJORITY ? 'pass' : 'fail'];
    if ('level' in transition) {
      if (index < answers.length - 1) throw new Error('Відповідь після завершення діагностики');
      return { status: 'completed', level: transition.level };
    }
    difficulty = transition.check;
    passed = 0;
    failed = 0;
  }

  const asked = new Set(answers.map(({ questionId }) => questionId));
  const question = pool.find((item) => item.difficulty === difficulty && !asked.has(item.id));
  return question ? { status: 'question', question } : { status: 'insufficient', difficulty };
}

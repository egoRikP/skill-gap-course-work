import type { QuestionFormat } from '../generated/prisma/enums.js';

/**
 * Правильна лише відповідь, що точно збігається з набором ключів: часткових балів немає.
 * Порожній вибір («Не знаю») — неправильна відповідь.
 */
export function isAnswerCorrect(correct: readonly string[], selected: readonly string[]): boolean {
  const expected = new Set(correct);
  const actual = new Set(selected);
  return expected.size === actual.size && [...expected].every((key) => actual.has(key));
}

/** Вибір складається з наявних варіантів без повторів; для SINGLE — не більше одного. */
export function isSelectionValid(
  question: { format: QuestionFormat; options: readonly { key: string }[] },
  selected: readonly string[],
): boolean {
  const options = new Set(question.options.map(({ key }) => key));
  return (
    new Set(selected).size === selected.length &&
    selected.every((key) => options.has(key)) &&
    (question.format === 'MULTIPLE' || selected.length <= 1)
  );
}

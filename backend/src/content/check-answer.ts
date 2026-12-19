/**
 * Правильна лише відповідь, що точно збігається з набором ключів: часткових балів немає.
 * Порожній вибір («Не знаю») — неправильна відповідь.
 */
export function isAnswerCorrect(correct: readonly string[], selected: readonly string[]): boolean {
  const expected = new Set(correct);
  const actual = new Set(selected);
  return expected.size === actual.size && [...expected].every((key) => actual.has(key));
}

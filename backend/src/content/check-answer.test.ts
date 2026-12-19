import { describe, expect, it } from 'vitest';
import { isAnswerCorrect } from './check-answer.js';

describe('isAnswerCorrect', () => {
  it.each<[string, string[], string[], boolean]>([
    ['single: правильна', ['a'], ['a'], true],
    ['single: неправильна', ['a'], ['b'], false],
    ['multiple: точний набір у будь-якому порядку', ['a', 'c'], ['c', 'a'], true],
    ['multiple: неповний набір', ['a', 'c'], ['a'], false],
    ['multiple: зайвий варіант', ['a', 'c'], ['a', 'b', 'c'], false],
    ['повтор ключа не замінює відсутній', ['a', 'c'], ['a', 'a'], false],
    ['«Не знаю»', ['a'], [], false],
  ])('%s', (_name, correct, selected, expected) => {
    expect(isAnswerCorrect(correct, selected)).toBe(expected);
  });
});

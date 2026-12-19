import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isAnswerCorrect } from '../content/check-answer.js';
import { contentSchema, parsePackage } from '../import/schemas.js';
import { nextDiagnosticStep, type DiagnosticAnswer } from './adaptive-test.js';

/** По три питання на складність: ID 11–13 мають складність 1, 21–23 — 2 тощо. */
const pool = [1, 2, 3, 4, 5].flatMap((difficulty) =>
  [1, 2, 3].map((n) => ({ id: difficulty * 10 + n, difficulty })),
);

/** Проходить спробу за записом «+» (правильно) і «-» (неправильно). */
function play(marks: string, questions = pool) {
  const answers: DiagnosticAnswer[] = [];
  const difficulties: number[] = [];
  for (const mark of marks) {
    const step = nextDiagnosticStep(questions, answers);
    if (step.status !== 'question') throw new Error(`Зайва відповідь: ${step.status}`);
    difficulties.push(step.question.difficulty);
    answers.push({ questionId: step.question.id, isCorrect: mark === '+' });
  }
  return {
    answers,
    difficulties,
    step: nextDiagnosticStep(questions, answers),
  };
}

describe('nextDiagnosticStep', () => {
  it('починає зі складності 2', () => {
    expect(play('').step).toEqual({
      status: 'question',
      question: pool[3],
    });
  });

  it.each([
    ['----', [2, 2, 1, 1], 0],
    ['--++', [2, 2, 1, 1], 1],
    ['++----', [2, 2, 4, 4, 3, 3], 2],
    ['++--++', [2, 2, 4, 4, 3, 3], 3],
    ['++++--', [2, 2, 4, 4, 5, 5], 4],
    ['++++++', [2, 2, 4, 4, 5, 5], 5],
  ])('маршрут %s через складності %j дає рівень %i', (marks, difficulties, level) => {
    expect(play(marks)).toMatchObject({
      difficulties,
      step: { status: 'completed', level },
    });
  });

  it.each([
    ['+-', 2],
    ['-+', 2],
    ['+-+', 4],
    ['-++', 4],
    ['+--', 1],
    ['-+-', 1],
  ])('після %s запитує складність %i', (marks, difficulty) => {
    expect(play(marks).step).toMatchObject({
      status: 'question',
      question: { difficulty },
    });
  });

  it('за будь-яких відповідей завершується за 4–9 різних питань', () => {
    const lengths = new Set<number>();
    const levels = new Set<number>();
    const explore = (marks: string) => {
      const { answers, step } = play(marks);
      if (step.status === 'question') {
        explore(`${marks}+`);
        explore(`${marks}-`);
        return;
      }
      if (step.status === 'insufficient')
        throw new Error('Трьох питань на складність має вистачати');
      expect(new Set(answers.map(({ questionId }) => questionId)).size).toBe(answers.length);
      lengths.add(answers.length);
      levels.add(step.level);
    };
    explore('');
    expect([...lengths].sort()).toEqual([4, 5, 6, 7, 8, 9]);
    expect([...levels].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('перервана спроба не має рівня', () => {
    expect(play('++-').step.status).toBe('question');
  });

  it('нестача питань не дає рівня 0', () => {
    const questions = pool.filter(({ id }) => id !== 13);
    expect(play('--+-', questions).step).toEqual({
      status: 'insufficient',
      difficulty: 1,
    });
    expect(nextDiagnosticStep([], [])).toEqual({
      status: 'insufficient',
      difficulty: 2,
    });
  });

  it('нестача не заважає, якщо третє питання не знадобилося', () => {
    const questions = pool.filter(({ id }) => id !== 13);
    expect(play('----', questions).step).toEqual({
      status: 'completed',
      level: 0,
    });
  });

  it('дотримується порядку пулу', () => {
    const step = nextDiagnosticStep([...pool].reverse(), []);
    expect(step).toMatchObject({ question: { id: 23 } });
  });

  it('відхиляє відповіді після завершення', () => {
    const { answers } = play('----');
    const extra = [...answers, { questionId: 13, isCorrect: true }];
    expect(() => nextDiagnosticStep(pool, extra)).toThrow('після завершення');
  });
});

describe('пілотний банк', () => {
  const { topics, questions } = parsePackage(
    contentSchema,
    JSON.parse(readFileSync(new URL('../../../data/content.pilot.json', import.meta.url), 'utf8')),
  );

  it.each(topics.map(({ key }) => key))('%s: визначає кожен рівень 0–5', (topic) => {
    const bank = questions
      .filter((q) => q.topic === topic && q.purpose === 'DIAGNOSTIC' && q.active)
      .map((question, id) => ({ ...question, id }));

    for (const level of [0, 1, 2, 3, 4, 5]) {
      const answers: DiagnosticAnswer[] = [];
      let step = nextDiagnosticStep(bank, answers);
      while (step.status === 'question') {
        // Користувач знає відповіді до свого рівня включно, а далі обирає «Не знаю».
        const { id, difficulty, correct } = step.question;
        const selected = difficulty <= level ? correct : [];
        answers.push({
          questionId: id,
          isCorrect: isAnswerCorrect(correct, selected),
        });
        step = nextDiagnosticStep(bank, answers);
      }
      expect(step).toEqual({ status: 'completed', level });
    }
  });
});

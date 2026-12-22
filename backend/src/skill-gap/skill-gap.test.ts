import { describe, expect, it } from 'vitest';
import { assessSkillGap, type TopicRequirement } from './skill-gap.js';

/** Тема окремої навички, якщо skillId не задано. */
const topic = (
  topicId: number,
  skillWeight: number,
  requiredLevel: number,
  confirmedLevel: number | null,
  skillId = topicId,
): TopicRequirement => ({ topicId, skillId, skillWeight, requiredLevel, confirmedLevel });

describe('assessSkillGap', () => {
  it('збігається з ручним прикладом: Q = 80%, C_min = 55%', () => {
    const result = assessSkillGap([
      topic(1, 0.3, 3, 3),
      topic(2, 0.3, 4, 2),
      topic(3, 0.2, 2, 1),
      topic(4, 0.2, 3, null),
    ]);
    expect(result.coverage).toBeCloseTo(0.8);
    expect(result.confirmedMatch).toBeCloseTo(0.55);
    expect(result.topics.map(({ gap }) => gap)).toEqual([0, 2, 1, null]);
    [0, 0.15, 0.1, 0.2].forEach((priority, i) =>
      expect(result.topics[i]!.priority).toBeCloseTo(priority),
    );
  });

  it('ділить вагу навички між її темами лише в агрегатах', () => {
    // w = 0.4, 0.4, 0.2; пріоритет рахується за повною W_s = 0.8.
    const result = assessSkillGap([
      topic(1, 0.8, 4, 4, 1),
      topic(2, 0.8, 4, 1, 1),
      topic(3, 0.2, 2, null, 2),
    ]);
    expect(result.coverage).toBeCloseTo(0.8);
    expect(result.confirmedMatch).toBeCloseTo(0.5);
    expect(result.topics[1]!.priority).toBeCloseTo(0.6);
  });

  it('без оцінок дає нульові показники, а розриви лишає невідомими', () => {
    const result = assessSkillGap([topic(1, 0.9, 3, null), topic(2, 0.5, 2, null)]);
    expect(result).toMatchObject({ coverage: 0, confirmedMatch: 0 });
    expect(result.topics.map(({ gap, priority }) => [gap, priority])).toEqual([
      [null, 0.9],
      [null, 0.5],
    ]);
  });

  it('відрізняє рівень 0 від неоціненої теми', () => {
    const result = assessSkillGap([topic(1, 0.5, 3, 0), topic(2, 0.5, 3, null)]);
    expect(result).toMatchObject({ coverage: 0.5, confirmedMatch: 0 });
    expect(result.topics.map(({ gap }) => gap)).toEqual([3, null]);
  });

  it('надлишкові знання не компенсують прогалин', () => {
    const result = assessSkillGap([topic(1, 0.5, 2, 5), topic(2, 0.5, 4, 2)]);
    expect(result.confirmedMatch).toBeCloseTo(0.75);
    expect(result.topics[0]).toMatchObject({ gap: 0, priority: 0 });
  });

  it('повна відповідність дає рівно 1', () => {
    const topics = [0.1, 0.2, 0.7, 0.35].map((weight, i) => topic(i, weight, 3, 3));
    expect(assessSkillGap(topics)).toMatchObject({ coverage: 1, confirmedMatch: 1 });
  });

  it('показує, скільки відповідності ще дасть кожна тема', () => {
    const result = assessSkillGap([
      topic(1, 0.8, 4, 4, 1),
      topic(2, 0.8, 4, 1, 1),
      topic(3, 0.2, 2, null, 2),
    ]);
    const potentials = result.topics.map(({ potential }) => potential);
    [0, 0.3, 0.2].forEach((value, i) => expect(potentials[i]).toBeCloseTo(value));
    // Разом із підтвердженим це вся ціль.
    expect(result.confirmedMatch + potentials.reduce((a, b) => a + b)).toBeCloseTo(1);
  });

  it('зберігає порядок і дані тем', () => {
    const topics = [2, 1].map((id) => ({ ...topic(id, 0.5, 2, 1), name: `Тема ${id}` }));
    expect(assessSkillGap(topics).topics.map(({ name }) => name)).toEqual(['Тема 2', 'Тема 1']);
  });

  it.each([
    ['порожній профіль', []],
    ['нульову вагу', [topic(1, 0, 3, 1)]],
    ['вагу NaN', [topic(1, NaN, 3, 1)]],
    ['вимогу 0', [topic(1, 0.5, 0, 1)]],
    ['рівень 6', [topic(1, 0.5, 3, 6)]],
  ])('відхиляє %s', (_name, topics) => {
    expect(() => assessSkillGap(topics)).toThrow();
  });
});

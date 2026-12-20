import { describe, expect, it } from 'vitest';
import { assessSkillGap } from '../skill-gap/skill-gap.js';
import { buildRoadmap, type RoadmapTopic } from './build-roadmap.js';

const topic = (
  topicId: number,
  confirmedLevel: number | null,
  priority: number,
  prerequisiteIds: number[] = [],
): RoadmapTopic => ({ topicId, requiredLevel: 3, confirmedLevel, priority, prerequisiteIds });

const summary = (topics: RoadmapTopic[]) =>
  buildRoadmap(topics).map(({ topicId, type, effectivePriority }) => [
    topicId,
    type,
    effectivePriority,
  ]);
const order = (topics: RoadmapTopic[]) => buildRoadmap(topics).map(({ topicId }) => topicId);

describe('buildRoadmap: кроки', () => {
  it('невідома тема — діагностика, нижче вимоги — навчання, решта без кроку', () => {
    const topics = [
      topic(1, null, 0.4),
      topic(2, 0, 0.3),
      topic(3, 2, 0.2),
      topic(4, 3, 0),
      topic(5, 5, 0),
    ];
    expect(summary(topics)).toEqual([
      [1, 'DIAGNOSTIC', 0.4],
      [2, 'LEARNING', 0.3],
      [3, 'LEARNING', 0.2],
    ]);
  });

  it('порожній план, якщо всі вимоги виконано або тем немає', () => {
    expect(buildRoadmap([topic(1, 3, 0), topic(2, 4, 0, [1])])).toEqual([]);
    expect(buildRoadmap([])).toEqual([]);
  });
});

describe('buildRoadmap: порядок', () => {
  it('за рівного пріоритету діагностика йде перед навчанням, далі — менший ID', () => {
    const topics = [topic(4, 1, 0.5), topic(3, 1, 0.5), topic(2, null, 0.5), topic(1, 1, 0.5)];
    expect(order(topics)).toEqual([2, 1, 3, 4]);
  });

  it('передумова успадковує пріоритет через ланцюжок', () => {
    // 1 → 2 → 3: важлива тема 3 піднімає обидві передумови над темою 4.
    const topics = [
      topic(1, 1, 0.1),
      topic(2, 1, 0.2, [1]),
      topic(3, 1, 0.9, [2]),
      topic(4, 1, 0.5),
    ];
    expect(summary(topics)).toEqual([
      [1, 'LEARNING', 0.9],
      [2, 'LEARNING', 0.9],
      [3, 'LEARNING', 0.9],
      [4, 'LEARNING', 0.5],
    ]);
  });

  it('успадковує найбільший пріоритет із кількох залежних тем', () => {
    const topics = [topic(1, 1, 0.1), topic(2, 1, 0.4, [1]), topic(3, 1, 0.7, [1])];
    expect(summary(topics)).toEqual([
      [1, 'LEARNING', 0.7],
      [3, 'LEARNING', 0.7],
      [2, 'LEARNING', 0.4],
    ]);
  });

  it('навчання чекає на діагностику передумови', () => {
    expect(summary([topic(1, null, 0.1), topic(2, 1, 0.8, [1])])).toEqual([
      [1, 'DIAGNOSTIC', 0.8],
      [2, 'LEARNING', 0.8],
    ]);
  });

  it('передумови діагностики ігноруються й не успадковують її пріоритет', () => {
    expect(summary([topic(1, 1, 0.1), topic(2, null, 0.8, [1])])).toEqual([
      [2, 'DIAGNOSTIC', 0.8],
      [1, 'LEARNING', 0.1],
    ]);
  });

  it('освоєна передумова не стримує навчання', () => {
    expect(summary([topic(1, 3, 0), topic(2, 1, 0.8, [1])])).toEqual([[2, 'LEARNING', 0.8]]);
  });

  it('працює з результатом ALG-03', () => {
    const prerequisites: Record<number, number[]> = { 1: [], 2: [1], 3: [2], 4: [] };
    const requirement = (topicId: number, skillWeight: number, confirmedLevel: number | null) => ({
      topicId,
      skillId: topicId,
      skillWeight,
      requiredLevel: 4,
      confirmedLevel,
    });
    const { topics } = assessSkillGap([
      requirement(1, 0.4, 2),
      requirement(2, 0.8, 1),
      requirement(3, 0.9, null),
      requirement(4, 0.5, 4),
    ]);
    const steps = buildRoadmap(
      topics.map((item) => ({ ...item, prerequisiteIds: prerequisites[item.topicId]! })),
    );
    // P: 3 — 0.9; 2 — 0.8 · 3/4 = 0.6; 1 — 0.4 · 2/4 = 0.2, але успадковує 0.6.
    expect(steps.map(({ topicId }) => topicId)).toEqual([3, 1, 2]);
    expect(steps[1]!.effectivePriority).toBeCloseTo(0.6);
    expect(steps[1]!.priority).toBeCloseTo(0.2);
  });
});

describe('buildRoadmap: помилки', () => {
  it.each([
    ['цикл', [topic(1, 1, 0.5, [2]), topic(2, 1, 0.5, [1])], 'Цикл'],
    ['цикл серед тем без кроків', [topic(1, 5, 0, [2]), topic(2, null, 0.5, [1])], 'Цикл'],
    ['залежність від себе', [topic(1, 1, 0.5, [1])], 'Цикл'],
    ['зовнішню передумову', [topic(1, 1, 0.5, [9])], 'не входить до профілю'],
    ['повтор теми', [topic(1, 1, 0.5), topic(1, 2, 0.5)], 'повторюються'],
  ])('відхиляє %s', (_name, topics, message) => {
    expect(() => buildRoadmap(topics)).toThrow(message);
  });
});

describe('buildRoadmap: рівність пріоритетів', () => {
  const plan = (weights: number[], levels: (number | null)[]) =>
    order(
      assessSkillGap(
        weights.map((skillWeight, i) => ({
          ...topic(i + 1, levels[i]!, 0),
          skillId: i + 1,
          skillWeight,
        })),
      ).topics,
    );

  // 0.8 · 3 / 3 = 0.8000000000000002, 0.7 · 3 / 3 = 0.6999999999999998.
  it.each([0.1, 0.7, 0.8])('похибка обчислень не змінює порядок для ваги %d', (weight) => {
    expect(plan([weight, weight], [0, null])).toEqual([2, 1]);
  });

  it('за однакового типу вирішує ID', () => {
    // 0.4 · 2 / 3 і 0.8 · 1 / 3 рівні математично.
    expect(plan([0.4, 0.8], [1, 2])).toEqual([1, 2]);
    expect(plan([0.8, 0.4], [2, 1])).toEqual([1, 2]);
  });

  it('справді різні близькі ваги лишаються різними', () => {
    expect(plan([0.8, 0.800001], [null, 0])).toEqual([2, 1]);
  });
});

describe('buildRoadmap: інваріанти на 300 графах', () => {
  /** Відтворюваний генератор (LCG), щоб невдалий випадок можна було повторити. */
  const createRandom = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };

  it('склад, залежності та успадкування коректні, а порядок входу не важливий', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const random = createRandom(seed);
      const size = 1 + Math.floor(random() * 10);
      // Передумови мають більший ID, щоб порядок за ID не збігався з потрібним.
      const topics = Array.from({ length: size }, (_, i) => {
        const level = Math.floor(random() * 7);
        const prerequisites = Array.from({ length: size - i - 1 }, (_, j) => i + j + 2);
        return topic(
          i + 1,
          level === 6 ? null : level,
          Math.floor(random() * 4) / 4,
          prerequisites.filter(() => random() < 0.3),
        );
      });
      const steps = buildRoadmap(topics);
      const position = new Map(steps.map(({ topicId }, index) => [topicId, index]));

      const expected = topics.filter((t) => t.confirmedLevel === null || t.confirmedLevel < 3);
      expect([...position.keys()].sort((a, b) => a - b)).toEqual(
        expected.map(({ topicId }) => topicId),
      );
      for (const step of steps) {
        expect(step.effectivePriority).toBeGreaterThanOrEqual(step.priority);
        if (step.type !== 'LEARNING') continue;
        for (const id of step.prerequisiteIds.filter((item) => position.has(item))) {
          expect(position.get(id)).toBeLessThan(position.get(step.topicId)!);
          expect(steps[position.get(id)!]!.effectivePriority).toBeGreaterThanOrEqual(
            step.effectivePriority,
          );
        }
      }
      const shuffled = topics
        .map((item) => [random(), item] as const)
        .sort(([a], [b]) => a - b)
        .map(([, item]) => item);
      expect(buildRoadmap(shuffled)).toEqual(steps);
    }
  });
});

import { describe, expect, it } from 'vitest';
import type { StartSignal } from '../diagnostics/start-check.js';
import { buildRoadmap, type RoadmapTopic } from './build-roadmap.js';
import { planSteps } from './plan-steps.js';

const topic = (
  topicId: number,
  priority: number,
  prerequisiteIds: number[] = [],
  confirmedLevel: number | null = null,
): RoadmapTopic => ({
  topicId,
  requiredLevel: 3,
  confirmedLevel,
  priority,
  prerequisiteIds,
});
const results = (signals: Record<number, StartSignal>) =>
  new Map(
    Object.entries(signals).map(([id, signal]) => [Number(id), { signal, deferredBy: null }]),
  );
const plan = (topics: RoadmapTopic[], signals: Record<number, StartSignal>) =>
  planSteps(topics, results(signals)).map(({ topicId, type }) => [topicId, type]);

describe('план після стартової перевірки', () => {
  it('без висновків збігається з ALG-04', () => {
    const topics = [topic(1, 0.5), topic(2, 0.9, [1], 1), topic(3, 0.7)];
    expect(planSteps(topics, new Map())).toEqual(buildRoadmap(topics));
  });

  it('відомі й відкладені теми — у кінці, навіть із найвищим пріоритетом', () => {
    const topics = [topic(1, 0.9), topic(2, 0.8, [1]), topic(3, 0.2), topic(4, 0.3)];
    expect(plan(topics, { 1: 'DEFERRED', 2: 'GOOD', 3: 'WEAK', 4: 'MIXED' })).toEqual([
      [4, 'DIAGNOSTIC'],
      [3, 'LEARNING'],
      [2, 'DIAGNOSTIC'],
      [1, 'DIAGNOSTIC'],
    ]);
  });

  it('тема, що чекає, іде після передумови й лишається перевіркою', () => {
    // Без цього перевірка залежної теми випередила б вивчення основ.
    const topics = [topic(1, 0.5), topic(2, 0.9, [1])];
    expect(plan(topics, { 1: 'NOT_STUDIED', 2: 'WAITING' })).toEqual([
      [1, 'LEARNING'],
      [2, 'DIAGNOSTIC'],
    ]);
  });

  it('рівень теми лишається невідомим', () => {
    const steps = planSteps([topic(1, 0.5), topic(2, 0.4)], results({ 1: 'WEAK', 2: 'GOOD' }));
    expect(steps.map(({ confirmedLevel }) => confirmedLevel)).toEqual([null, null]);
  });

  it('повна перевірка важливіша за висновок', () => {
    expect(plan([topic(1, 0.5, [], 1), topic(2, 0.4, [], 3)], { 1: 'GOOD', 2: 'WEAK' })).toEqual([
      [1, 'LEARNING'],
    ]);
  });
});

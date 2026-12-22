import type { StartResult } from '../diagnostics/start-check.js';
import { buildRoadmap, type RoadmapStep, type RoadmapTopic } from './build-roadmap.js';

/**
 * Порядок ALG-04 з урахуванням стартової перевірки (ALG-05). Сам ALG-04 не змінюється:
 * попередні висновки лише замінюють йому невідомий рівень теми. На вимоги, прогалини
 * та відповідність цілі вони не впливають.
 *
 * - «Не вивчав» і жодної правильної відповіді — навчання, як за рівня 0;
 * - тема чекає на передумову — теж іде після неї, але лишається перевіркою;
 * - тему, схоже, знають або її перевірку відкладено — у кінці плану.
 */
export function planSteps<T extends RoadmapTopic>(
  topics: readonly T[],
  results: ReadonlyMap<number, StartResult>,
): RoadmapStep<T>[] {
  const signalOf = (topic: RoadmapTopic) =>
    topic.confirmedLevel === null ? (results.get(topic.topicId)?.signal ?? null) : null;
  const isPostponed = (topic: RoadmapTopic) =>
    signalOf(topic) === 'GOOD' || signalOf(topic) === 'DEFERRED';

  const original = new Map(topics.map((topic) => [topic.topicId, topic]));
  const main = buildRoadmap(
    topics.map((topic) => {
      const signal = signalOf(topic);
      if (isPostponed(topic)) return { ...topic, confirmedLevel: topic.requiredLevel };
      const isLearning = signal === 'WEAK' || signal === 'NOT_STUDIED' || signal === 'WAITING';
      return isLearning ? { ...topic, confirmedLevel: 0 } : topic;
    }),
  ).map((step): RoadmapStep<T> => {
    const topic = original.get(step.topicId)!;
    return {
      ...step,
      confirmedLevel: topic.confirmedLevel,
      type: signalOf(topic) === 'WAITING' ? 'DIAGNOSTIC' : step.type,
    };
  });
  const postponed = topics
    .filter(isPostponed)
    .map((topic): RoadmapStep<T> => ({
      ...topic,
      type: 'DIAGNOSTIC',
      effectivePriority: topic.priority,
    }))
    .toSorted(
      (a, b) =>
        Number(signalOf(a) === 'DEFERRED') - Number(signalOf(b) === 'DEFERRED') ||
        b.effectivePriority - a.effectivePriority ||
        a.topicId - b.topicId,
    );
  return [...main, ...postponed];
}

/** ALG-04: кроки персональної Roadmap і рекомендований порядок їх виконання. */

export interface RoadmapTopic {
  topicId: number;
  /** R_i, 1–5 */
  requiredLevel: number;
  /** U_i, 0–5; null — не оцінено. */
  confirmedLevel: number | null;
  /** P_i з ALG-03. */
  priority: number;
  /** Передумови теми; усі належать тому самому профілю. */
  prerequisiteIds: readonly number[];
}

export type StepType = 'DIAGNOSTIC' | 'LEARNING';

export type RoadmapStep<T extends RoadmapTopic> = T & {
  type: StepType;
  /** P* — найбільший з пріоритетів теми та залежних від неї кроків. */
  effectivePriority: number;
};

type Graph = ReadonlyMap<number, readonly number[]>;

/** U ≥ R — новий крок не потрібен. */
function stepType({ requiredLevel, confirmedLevel }: RoadmapTopic): StepType | null {
  if (confirmedLevel === null) return 'DIAGNOSTIC';
  return confirmedLevel < requiredLevel ? 'LEARNING' : null;
}

/**
 * Сортування Кана: серед вершин без невиконаних передумов наступною стає найменша за compare.
 * prerequisites задає передумови кожної вершини.
 */
function sortTopologically(
  prerequisites: Graph,
  compare: (a: number, b: number) => number,
): number[] {
  const waiting = new Map([...prerequisites].map(([id, items]) => [id, new Set(items)]));
  const order: number[] = [];
  while (waiting.size > 0) {
    const ready = [...waiting].filter(([, items]) => items.size === 0).map(([id]) => id);
    if (ready.length === 0) {
      throw new Error(`Цикл залежностей між темами: ${[...waiting.keys()].join(', ')}`);
    }
    const next = ready.reduce((best, id) => (compare(id, best) < 0 ? id : best));
    order.push(next);
    waiting.delete(next);
    for (const items of waiting.values()) items.delete(next);
  }
  return order;
}

/**
 * На вході — усі обов'язкові теми профілю. Порожній результат означає,
 * що всі вимоги виконано. Результат не залежить від порядку вхідних тем.
 */
export function buildRoadmap<T extends RoadmapTopic>(topics: readonly T[]): RoadmapStep<T>[] {
  const ids = new Set(topics.map(({ topicId }) => topicId));
  if (ids.size < topics.length) throw new Error('Теми профілю повторюються');
  for (const { topicId, prerequisiteIds } of topics) {
    const external = prerequisiteIds.find((id) => !ids.has(id));
    if (external !== undefined) {
      throw new Error(`Передумова ${external} теми ${topicId} не входить до профілю`);
    }
  }
  // Цикл відхиляємо в усьому профілі, навіть якщо зараз він не впливає на кроки.
  const topicOrder = sortTopologically(
    new Map(topics.map(({ topicId, prerequisiteIds }) => [topicId, prerequisiteIds])),
    (a, b) => a - b,
  );

  const steps = new Map<number, RoadmapStep<T>>();
  for (const topic of topics) {
    const type = stepType(topic);
    if (type) steps.set(topic.topicId, { ...topic, type, effectivePriority: topic.priority });
  }

  // Ребро A → B активне, лише якщо B вивчають, а A має крок будь-якого типу.
  // Діагностику можна пройти будь-коли, тому її передумови ігноруються.
  const activePrerequisites: Graph = new Map(
    [...steps.values()].map(({ topicId, type, prerequisiteIds }) => [
      topicId,
      type === 'LEARNING' ? prerequisiteIds.filter((id) => steps.has(id)) : [],
    ]),
  );

  // Від залежних тем до передумов, тож на момент передачі P* кроку вже остаточний.
  for (const topicId of topicOrder.toReversed()) {
    const step = steps.get(topicId);
    if (!step) continue;
    for (const id of activePrerequisites.get(topicId)!) {
      const prerequisite = steps.get(id)!;
      prerequisite.effectivePriority = Math.max(
        prerequisite.effectivePriority,
        step.effectivePriority,
      );
    }
  }

  const typeRank = { DIAGNOSTIC: 0, LEARNING: 1 };
  // Похибка дробових обчислень (0.8 · 3 / 3 > 0.8) не має порушувати рівність пріоритетів.
  const rank = ({ effectivePriority }: RoadmapStep<T>) => Math.round(effectivePriority * 1e9);
  return sortTopologically(activePrerequisites, (idA, idB) => {
    const a = steps.get(idA)!;
    const b = steps.get(idB)!;
    return rank(b) - rank(a) || typeRank[a.type] - typeRank[b.type] || idA - idB;
  }).map((id) => steps.get(id)!);
}

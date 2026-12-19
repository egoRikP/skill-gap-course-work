/** Початкова діагностика охоплює не більше тем (ALG-02). */
const MAX_INITIAL_TOPICS = 4;

export interface InitialTopicCandidate {
  topicId: number;
  isBase: boolean;
  /** Зафіксована вага W навички теми. */
  weight: number;
}

/**
 * Базові теми за спаданням ваги; за рівних ваг — за ID, щоб порядок був сталим.
 * Уже оцінені теми лишаються в переліку з рівнем і не замінюються іншими.
 * confirmedLevel: null — не оцінено, 0 — рівень 1 не підтверджено.
 */
export function selectInitialTopics<T extends InitialTopicCandidate>(
  topics: readonly T[],
  confirmedLevels: ReadonlyMap<number, number>,
): (T & { confirmedLevel: number | null })[] {
  return topics
    .filter(({ isBase }) => isBase)
    .sort((a, b) => b.weight - a.weight || a.topicId - b.topicId)
    .slice(0, MAX_INITIAL_TOPICS)
    .map((topic) => ({ ...topic, confirmedLevel: confirmedLevels.get(topic.topicId) ?? null }));
}

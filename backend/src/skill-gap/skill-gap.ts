/** ALG-03: порівняння підтверджених рівнів із вимогами профілю. */

export interface TopicRequirement {
  topicId: number;
  skillId: number;
  /** W_s — зафіксована вага навички. */
  skillWeight: number;
  /** R_i, 1–5 */
  requiredLevel: number;
  /** U_i, 0–5; null — не оцінено. */
  confirmedLevel: number | null;
}

export interface TopicAssessment {
  /** G_i = max(0, R_i − U_i); null — розрив невідомий. */
  gap: number | null;
  /** P_i = W_s · G_i / R_i; для неоціненої теми — пріоритет діагностики W_s. */
  priority: number;
  /** Наскільки зросте C_min, якщо підтвердити потрібний рівень, 0–1. */
  potential: number;
}

export interface SkillGap<T extends TopicRequirement> {
  /** Теми в порядку вхідних даних. */
  topics: (T & TopicAssessment)[];
  /** Q — частка ваги оцінених тем, 0–1. */
  coverage: number;
  /** C_min — підтверджена відповідність усьому профілю, 0–1; неоцінені теми її не збільшують. */
  confirmedMatch: number;
}

function assertValid(topic: TopicRequirement) {
  const { topicId, skillWeight, requiredLevel, confirmedLevel } = topic;
  const isLevel = (value: number, min: number) =>
    Number.isInteger(value) && value >= min && value <= 5;
  if (!(skillWeight > 0)) throw new Error(`Вага навички теми ${topicId} має бути додатною`);
  if (!isLevel(requiredLevel, 1)) throw new Error(`Некоректна вимога теми ${topicId}`);
  if (confirmedLevel !== null && !isLevel(confirmedLevel, 0)) {
    throw new Error(`Некоректний рівень теми ${topicId}`);
  }
}

/** На вході — усі обов'язкові теми профілю. */
export function assessSkillGap<T extends TopicRequirement>(topics: readonly T[]): SkillGap<T> {
  if (topics.length === 0) throw new Error('Профіль не має тем');
  topics.forEach(assertValid);

  // m_s: вага навички ділиться порівну між її темами.
  const topicCounts = new Map<number, number>();
  for (const { skillId } of topics) topicCounts.set(skillId, (topicCounts.get(skillId) ?? 0) + 1);

  const topicWeight = ({ skillId, skillWeight }: T) => skillWeight / topicCounts.get(skillId)!;
  const total = topics.reduce((sum, topic) => sum + topicWeight(topic), 0);

  let assessed = 0;
  let matched = 0;
  const assessments = topics.map((topic) => {
    const { skillWeight, requiredLevel, confirmedLevel } = topic;
    const share = topicWeight(topic) / total;
    if (confirmedLevel === null) {
      return { ...topic, gap: null, priority: skillWeight, potential: share };
    }
    assessed += topicWeight(topic);
    // Надлишок знань не компенсує прогалин в інших темах.
    const match = Math.min(1, confirmedLevel / requiredLevel);
    matched += topicWeight(topic) * match;
    const gap = Math.max(0, requiredLevel - confirmedLevel);
    return {
      ...topic,
      gap,
      priority: (skillWeight * gap) / requiredLevel,
      potential: share * (1 - match),
    };
  });

  return { topics: assessments, coverage: assessed / total, confirmedMatch: matched / total };
}

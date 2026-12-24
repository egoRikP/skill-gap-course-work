import { formatCount, formatFrequency, formatList } from '../format';
import { isPostponed } from './step';
import type { Roadmap, RoadmapStep, SkillGap, SkillGapTopic } from './types';

const isHigher = (a: number, b: number) => a - b > 1e-9;

/**
 * Чому саме цей крок карти перший, за фактичними правилами ALG-03 і ALG-04.
 * Пріоритет кроку вищий за власний пріоритет теми, лише якщо його успадковано від залежної теми.
 */
export function stepReason(step: RoadmapStep, roadmap: Roadmap, skillGap: SkillGap): string[] {
  const topic = skillGap.topics.find(({ key }) => key === step.topic.key);
  if (!topic) return [];

  if (isHigher(step.priority, topic.priority)) {
    const dependents = roadmap.steps.filter(
      ({ status, prerequisites, priority }) =>
        status === 'PENDING' &&
        prerequisites.includes(topic.name) &&
        !isHigher(step.priority, priority),
    );
    if (dependents.length > 0) {
      const names = formatList(dependents.map((item) => `«${item.topic.name}»`));
      return [
        `На цю тему ${dependents.length === 1 ? 'спирається тема' : 'спираються теми'} ${names} з вищим пріоритетом, тому починати варто з неї.`,
      ];
    }
  }
  const missing =
    topic.gap === null
      ? `Тему ще не оцінено, тому її пріоритет визначає вага навички ${topic.skill}.`
      : `До потрібного рівня бракує ${formatCount(topic.gap, ['рівня', 'рівнів', 'рівнів'])}. Пріоритет залежить від цієї прогалини та ваги навички ${topic.skill}.`;
  // Відкладені теми можуть мати вищий пріоритет, але вони, схоже, вже відомі.
  const scope = roadmap.steps.some(isPostponed)
    ? 'жодна тема, яку варто вчити чи перевірити зараз'
    : 'жодна незавершена тема';
  return [`${missing} Вищого пріоритету не має ${scope}.`, ...weightSource(topic, skillGap)];
}

/** З чого складається вага W: частота впливає на неї лише за достатньої вибірки (ALG-01). */
function weightSource({ skill, skillKey }: SkillGapTopic, { skills, sample }: SkillGap): string[] {
  const share = skills.find(({ key }) => key === skillKey)?.marketShare ?? null;
  if (share === null || sample.size < sample.minSize) {
    return ['Вакансій для розрахунку замало, тож вагу визначає лише експертна оцінка.'];
  }
  return [
    `${skill} згадано у ${formatFrequency(share)} вакансій вибірки. Вага порівну враховує цю частоту та експертну оцінку.`,
  ];
}

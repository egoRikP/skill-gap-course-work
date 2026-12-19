import { findCycle, type CatalogState } from '../import/validate.js';
import { checkTopicBank } from './question-bank.js';

/** Причини, через які профіль не можна опублікувати; порожній список — профіль готовий. */
export function findReadinessIssues(key: string, state: CatalogState): string[] {
  const profile = state.profiles.get(key);
  if (!profile) return [`Профіль ${key} не знайдено`];
  if (profile.status !== 'DRAFT') {
    return [`Профіль уже має стан ${profile.status}, публікують лише Draft`];
  }

  const issues: string[] = [];
  const skills = new Set(profile.skills.map(({ skill }) => skill));
  const topics = new Map(profile.topics.map(({ topic }) => [topic, state.topics.get(topic)!]));

  if (skills.size === 0) issues.push('Немає вимог до навичок');
  if (topics.size === 0) issues.push('Немає обов\'язкових тем');
  else if (!profile.topics.some(({ isBase }) => isBase)) {
    issues.push('Немає базових тем для початкової діагностики');
  }

  const covered = new Set([...topics.values()].map(({ skill }) => skill));
  for (const skill of skills) {
    if (!covered.has(skill)) issues.push(`Навичка "${skill}" не має жодної теми в профілі`);
  }

  for (const [topic, { skill, prerequisites }] of topics) {
    if (!skills.has(skill)) {
      issues.push(`Тема "${topic}": її навички "${skill}" немає серед вимог профілю`);
    }
    for (const prerequisite of prerequisites) {
      if (!topics.has(prerequisite)) {
        issues.push(`Тема "${topic}": передумова "${prerequisite}" не входить до профілю`);
      }
    }
  }

  const cycle = findCycle(new Map([...topics].map(([topic, t]) => [topic, t.prerequisites])));
  if (cycle) issues.push(`Цикл залежностей: ${cycle.join(' → ')}`);

  for (const topic of topics.keys()) {
    for (const { label, count, min } of checkTopicBank(
      topic,
      state.questions.values(),
      state.materials.values(),
    )) {
      if (count < min) issues.push(`Тема "${topic}": ${label} — ${count} з ${min}`);
    }
  }
  return issues;
}

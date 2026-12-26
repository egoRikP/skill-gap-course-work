import { formatList, formatShare } from '../format';
import type { RoadmapStep } from './types';

/** Тему, схоже, вже знають: до неї можна повернутися наприкінці. */
export const isPostponed = ({ signal }: RoadmapStep) => signal === 'GOOD' || signal === 'DEFERRED';

/** Назва головної дії кроку. */
export function stepAction({ type, signal }: RoadmapStep): string {
  if (type === 'LEARNING') return signal === null ? 'Вивчити тему' : 'Почати з матеріалу';
  if (signal === 'MIXED') return 'Уточнити рівень';
  if (signal === 'GOOD') return 'Підтвердити рівень';
  return 'Перевірити знання';
}

/** Рівень за шкалою до 5; null — не оцінено. */
export const levelFacts = (current: number | null, required: number): string =>
  current === null
    ? `Не оцінено. Потрібен рівень ${required} з 5.`
    : `Ваш рівень: ${current} з 5. Потрібен ${required}.`;

/** Що відомо про тему. Попередній висновок не видаємо за підтверджений рівень. */
export function stepState({
  signal,
  deferredBy,
  confirmedLevel,
  targetLevel,
}: RoadmapStep): string {
  if (confirmedLevel !== null) return levelFacts(confirmedLevel, targetLevel);
  switch (signal) {
    case 'NOT_STUDIED':
      return 'Ще не вивчали';
    case 'WEAK':
      return 'Стартова перевірка: 0 із 2';
    case 'MIXED':
      return 'Стартова перевірка: 1 із 2';
    case 'GOOD':
      return 'Стартова перевірка: 2 із 2';
    case 'DEFERRED':
      return `Ви впоралися з темою «${deferredBy}»`;
    default:
      return levelFacts(null, targetLevel);
  }
}

/** Скільки відповідності дасть вивчення теми; для інших кроків користь ще невідома. */
export function stepGain({ type }: RoadmapStep, potential: number | undefined): string | null {
  return type === 'LEARNING' && potential ? `До +${formatShare(potential)} до цілі.` : null;
}

export const prerequisiteNote = ({ prerequisites }: RoadmapStep): string | null =>
  prerequisites.length > 0 ? `Бажано спершу: ${formatList(prerequisites)}.` : null;

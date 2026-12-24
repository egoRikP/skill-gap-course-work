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

/** Що відомо про тему. Попередній висновок не видаємо за підтверджений рівень. */
export function stepState({
  signal,
  deferredBy,
  confirmedLevel,
  targetLevel,
}: RoadmapStep): string {
  if (confirmedLevel !== null) return `Ваш рівень: ${confirmedLevel} · потрібен ${targetLevel}`;
  switch (signal) {
    case 'NOT_STUDIED':
      return 'Ви позначили «Не вивчав»';
    case 'WEAK':
      return 'Правильних відповідей на старті: 0 з 2';
    case 'MIXED':
      return 'Правильних відповідей на старті: 1 з 2';
    case 'GOOD':
      return 'Правильних відповідей на старті: 2 з 2';
    case 'DEFERRED':
      return `Ви впоралися з темою «${deferredBy}»`;
    default:
      return `Не оцінено · потрібен рівень ${targetLevel}`;
  }
}

/** Скільки відповідності дасть вивчення теми; для інших кроків користь ще невідома. */
export function stepGain({ type }: RoadmapStep, potential: number | undefined): string | null {
  return type === 'LEARNING' && potential ? `до +${formatShare(potential)} до цілі` : null;
}

export const prerequisiteNote = ({ prerequisites }: RoadmapStep): string | null =>
  prerequisites.length > 0 ? `Бажано спершу: ${formatList(prerequisites)}` : null;

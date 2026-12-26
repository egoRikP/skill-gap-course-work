import { formatCount, formatList, formatShare } from '../format';
import type { LearningTopic, RoadmapStep } from './types';

/** Тему, схоже, вже знають: до неї можна повернутися наприкінці. */
export const isPostponed = ({ signal }: RoadmapStep) => signal === 'GOOD' || signal === 'DEFERRED';

/** Назва перевірки теми: однакова в карті й на сторінці теми. */
export function checkLabel({
  confirmedLevel,
  signal,
}: Pick<RoadmapStep, 'confirmedLevel' | 'signal'>): string {
  if (confirmedLevel !== null) return 'Перевірити знання знову';
  if (signal === 'MIXED') return 'Уточнити рівень';
  return signal === 'GOOD' ? 'Підтвердити рівень' : 'Перевірити знання';
}

/** Назва головної дії кроку. */
export function stepAction(step: RoadmapStep): string {
  if (step.type === 'DIAGNOSTIC') return checkLabel(step);
  return step.signal === null ? 'Вивчити тему' : 'Почати з матеріалу';
}

/** Рівень за шкалою до 5; null — не оцінено. */
export const levelFacts = (current: number | null, required: number): string =>
  current === null
    ? `Не оцінено. Потрібен рівень ${required} з 5.`
    : `Ваш рівень: ${current} з 5. Потрібен ${required}.`;

/** Стартова перевірка ставить по два питання на тему. */
const startScore = (correct: number): string =>
  `На старті: ${formatCount(correct, ['правильна відповідь', 'правильні відповіді', 'правильних відповідей'])} із 2`;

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
      return startScore(0);
    case 'MIXED':
      return startScore(1);
    case 'GOOD':
      return startScore(2);
    case 'DEFERRED':
      return `Ви впоралися з темою «${deferredBy}»`;
    default:
      return levelFacts(null, targetLevel);
  }
}

/** Порада на сторінці теми: з чого почати за тим, що вже відомо. */
export function topicAdvice({ step, confirmedLevel }: LearningTopic): string {
  if (step.status === 'COMPLETED') return 'Вимогу вашої цілі виконано.';
  if (confirmedLevel !== null) return 'Почніть із матеріалу нижче, а потім перевірте знання знову.';
  switch (step.signal) {
    case 'NOT_STUDIED':
      return 'Почніть із матеріалу нижче.';
    case 'WEAK':
      return `${startScore(0)}. Почніть із матеріалу нижче.`;
    case 'MIXED':
      return `${startScore(1)}. Уточніть рівень перевіркою. Якщо не впевнені, почніть із матеріалу.`;
    case 'GOOD':
      return `${startScore(2)}. Підтвердьте рівень повною перевіркою.`;
    case 'DEFERRED':
      return `Ви впоралися з темою «${step.deferredBy}», тож цю, схоже, знаєте. Підтвердьте рівень перевіркою.`;
    default:
      return 'Перевірте знання, щоб визначити рівень. Якщо не впевнені, почніть із матеріалу.';
  }
}

/** Скільки відповідності дасть вивчення теми; для інших кроків користь ще невідома. */
export function stepGain({ type }: RoadmapStep, potential: number | undefined): string | null {
  return type === 'LEARNING' && potential ? `До +${formatShare(potential)} до цілі.` : null;
}

export const prerequisiteNote = ({ prerequisites }: RoadmapStep): string | null =>
  prerequisites.length > 0 ? `Бажано спершу: ${formatList(prerequisites)}.` : null;

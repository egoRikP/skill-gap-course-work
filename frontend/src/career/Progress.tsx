import { formatCount, formatShare } from '../format';
import { isPostponed } from './step';
import type { Roadmap, SkillGap } from './types';

/**
 * Що людина вже знає: одна поділка — одна тема. Числа збігаються з вкладками карти.
 * «Схоже, знаю» — висновок стартової перевірки, тож до підтвердженого його не додаємо.
 */
export function Progress({ skillGap, roadmap }: { skillGap: SkillGap; roadmap: Roadmap }) {
  const { topics, coverage, confirmedMatch } = skillGap;
  const isAssessed = topics.some(({ gap }) => gap !== null);
  const hasMap = roadmap.status !== 'NOT_GENERATED';
  const known = topics.filter(({ gap }) => gap === 0).length;
  const likely = roadmap.steps.filter(
    (step) => step.status === 'PENDING' && isPostponed(step),
  ).length;
  const rest = topics.length - known - likely;
  // Без карти ще не відомо, що з неоціненого треба опрацювати.
  const unknown = hasMap ? 0 : topics.filter(({ gap }) => gap === null).length;
  const groups = [
    { label: 'Знаю', count: known, color: 'bg-success' },
    { label: 'Схоже, знаю', count: likely, color: 'bg-success-line' },
    { label: 'Опрацювати', count: rest - unknown, color: 'bg-gap' },
    { label: 'Не перевірено', count: unknown, color: 'bg-line' },
  ].filter(({ label, count }) => count > 0 || label === 'Знаю');

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="font-semibold">
          Мої знання{' '}
          <span className="font-normal text-muted">
            · {formatCount(topics.length, ['тема', 'теми', 'тем'])}
          </span>
        </h3>
        {/* До першої повної перевірки 0 % сприймалися б як результат. */}
        {isAssessed && (
          <p className="text-sm text-muted">
            Відповідність цілі{' '}
            <span className="ml-1 text-2xl font-bold tracking-tight text-ink tabular-nums">
              {formatShare(confirmedMatch)}
            </span>
          </p>
        )}
      </div>
      <div aria-hidden="true" className="flex gap-1">
        {groups.flatMap(({ label, count, color }) =>
          Array.from({ length: count }, (_, index) => (
            <span key={`${label}-${index}`} className={`h-2.5 flex-1 rounded-full ${color}`} />
          )),
        )}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {groups.map(({ label, count, color }) => (
          <li key={label} className="inline-flex items-center gap-2">
            <span aria-hidden="true" className={`size-2.5 rounded-full ${color}`} />
            <span>
              {label} <span className="font-semibold tabular-nums">{count}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="hidden text-sm text-muted print:block">
        Зважене покриття перевірками: {formatShare(coverage)}
      </p>
    </div>
  );
}

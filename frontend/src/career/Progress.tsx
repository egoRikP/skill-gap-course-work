import { LevelLegend } from '../components/LevelScale';
import { ProgressBar } from '../components/ProgressBar';
import { formatCount, formatShare } from '../format';
import type { SkillGap } from './types';

/** Прогрес цілі: його змінює лише повна перевірка теми, а не стартова. */
export function Progress({ skillGap }: { skillGap: SkillGap }) {
  const { topics, coverage, confirmedMatch } = skillGap;
  const assessed = topics.filter(({ gap }) => gap !== null).length;
  const satisfied = topics.filter(({ gap }) => gap === 0).length;
  const total = formatCount(topics.length, ['теми', 'тем', 'тем']);

  if (assessed === 0) {
    // 0 % сприймалися б як результат.
    return (
      <div className="border-t border-line pt-4">
        <h3 className="font-semibold">Відповідність цілі ще не підтверджено</h3>
        <p className="mt-0.5 text-sm text-muted">
          Вона з’явиться після першої повної перевірки теми.
        </p>
      </div>
    );
  }
  return (
    <div className="border-t border-line pt-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-semibold">Підтверджена відповідність цілі</h3>
        <p className="text-2xl font-bold tracking-tight tabular-nums">
          {formatShare(confirmedMatch)}
        </p>
      </div>
      <div className="mt-2 flex">
        <ProgressBar share={confirmedMatch} />
      </div>
      <div className="mt-2 -mb-3 flex flex-wrap items-center gap-x-6 text-sm text-muted">
        <p>
          Вимогу виконано: {satisfied} з {total} · перевірено: {assessed}
        </p>
        <details className="open:w-full print:hidden">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold hover:text-primary">
            Що означають ці показники?
          </summary>
          <div className="grid max-w-2xl gap-2 pb-4">
            <p>
              Відповідність цілі показує, яку частину вимог підтвердили повні перевірки тем.
              Стартова перевірка її не змінює. Неоцінені теми її не збільшують, але це не означає,
              що ви їх не знаєте.
            </p>
            <p>
              Перевірені теми охоплюють {formatShare(coverage)} вимог, якщо враховувати важливість
              навичок.
            </p>
            <p>Ваш рівень теми — від 0 до 5, потрібний — від 1 до 5. Поділки шкали:</p>
            <LevelLegend />
          </div>
        </details>
        <p className="hidden print:block">Зважене покриття перевірками: {formatShare(coverage)}</p>
      </div>
    </div>
  );
}

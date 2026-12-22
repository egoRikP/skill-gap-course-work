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
      <div>
        <h3 className="font-semibold">Відповідність цілі ще не підтверджено</h3>
        <p className="mt-0.5 text-sm text-muted">
          Вона з’явиться після першої повної перевірки теми.
        </p>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-semibold">Підтверджена відповідність цілі</h3>
        <p className="text-3xl font-bold tracking-tight tabular-nums">
          {formatShare(confirmedMatch)}
        </p>
      </div>
      <div className="flex">
        <ProgressBar share={confirmedMatch} />
      </div>
      <p className="text-sm text-muted">
        Вимогу виконано: {satisfied} з {total} · перевірено: {assessed}
      </p>
      <p className="hidden text-sm text-muted print:block">
        Зважене покриття перевірками: {formatShare(coverage)}
      </p>
    </div>
  );
}

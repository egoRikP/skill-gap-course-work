import { LevelLegend } from '../components/LevelScale';
import { ProgressBar } from '../components/ProgressBar';
import { formatCount, formatShare } from '../format';
import type { SkillGap } from './types';

/** Прогрес цілі: один головний показник і скільки тем у кожному стані. */
export function Progress({ skillGap }: { skillGap: SkillGap }) {
  const { topics, coverage, confirmedMatch } = skillGap;
  const unknown = topics.filter(({ gap }) => gap === null).length;
  const satisfied = topics.filter(({ gap }) => gap === 0).length;
  const assessed = topics.length - unknown;

  return (
    <div className="grid min-w-0 content-start gap-4">
      {assessed > 0 ? (
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="font-semibold">Підтверджена відповідність цілі</h3>
            <p className="text-2xl font-bold tracking-tight tabular-nums">
              {formatShare(confirmedMatch)}
            </p>
          </div>
          <div className="flex">
            <ProgressBar share={confirmedMatch} />
          </div>
        </div>
      ) : (
        // Без жодної перевірки 0 % сприймалися б як результат.
        <p className="text-muted">
          Ваш рівень ще невідомий. Відповідність цілі з’явиться після першої перевірки знань.
        </p>
      )}
      <dl className="grid grid-cols-3 gap-3">
        <Count term="Вимогу виконано" value={satisfied} color="text-success" />
        <Count term="Є прогалини" value={topics.length - unknown - satisfied} color="text-warning" />
        <Count term="Не оцінено" value={unknown} color="text-muted-strong" />
      </dl>
      <div className={`text-sm text-muted ${assessed > 0 ? '-mb-3' : ''}`}>
        <p>
          Оцінено {assessed} з {formatCount(topics.length, ['теми', 'тем', 'тем'])}
        </p>
        {assessed > 0 && (
          <>
            <details className="print:hidden">
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold hover:text-primary">
                Що означають ці показники?
              </summary>
              <div className="grid max-w-2xl gap-2 pb-1">
                <p>
                  Відповідність цілі показує, яку частину вимог уже підтвердили перевірки знань.
                  Неоцінені теми її не збільшують, але це не означає, що ви їх не знаєте.
                </p>
                <p>
                  Оцінені теми охоплюють {formatShare(coverage)} вимог, якщо враховувати важливість
                  навичок.
                </p>
                <p>Ваш рівень теми — від 0 до 5, потрібний — від 1 до 5. Поділки шкали:</p>
                <LevelLegend />
              </div>
            </details>
            <p className="hidden print:block">
              Зважене покриття перевірками: {formatShare(coverage)}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Count({ term, value, color }: { term: string; value: number; color: string }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-sm text-muted">{term}</dt>
      <dd className={`text-2xl font-bold tabular-nums ${color}`}>{value}</dd>
    </div>
  );
}

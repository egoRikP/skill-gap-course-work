import { useId, useState } from 'react';
import { Icon } from '../components/Icon';
import { formatCount, formatShare } from '../format';
import type { Roadmap, SkillGap } from './types';

/**
 * Що людина вже знає: одна поділка — одна тема. «Вивчити» й «Перевірити» відповідають діям карти;
 * висновок стартової перевірки «Схоже, знаю» рівня не підтверджує, тож такі теми — «Перевірити».
 */
export function Progress({ skillGap, roadmap }: { skillGap: SkillGap; roadmap: Roadmap }) {
  const { topics, coverage, confirmedMatch } = skillGap;
  const [isHintOpen, setIsHintOpen] = useState(false);
  const hintId = useId();
  // До першої повної перевірки 0 % сприймалися б як результат.
  const isAssessed = topics.some(({ gap }) => gap !== null);
  const hasMap = roadmap.status !== 'NOT_GENERATED';
  const known = topics.filter(({ gap }) => gap === 0).length;
  // Без карти вчити радимо лише підтверджені прогалини.
  const learn = hasMap
    ? roadmap.steps.filter(({ status, type }) => status === 'PENDING' && type === 'LEARNING').length
    : topics.filter(({ gap }) => gap !== null && gap > 0).length;
  const groups = [
    { label: 'Підтверджено', count: known, color: 'bg-success' },
    { label: 'Вивчити', count: learn, color: 'bg-gap' },
    { label: 'Перевірити', count: topics.length - known - learn, color: 'bg-line' },
  ].filter(({ label, count }) => count > 0 || label === 'Підтверджено');

  return (
    <div className="grid gap-2.5">
      <div className="flex items-start justify-between gap-x-4">
        <div className="min-w-0">
          <div className="flex items-center">
            <h3 className="font-semibold">{isAssessed ? 'Відповідність цілі' : 'Мої знання'}</h3>
            {isAssessed && (
              <button
                type="button"
                aria-label="Що означає відсоток"
                aria-expanded={isHintOpen}
                aria-controls={hintId}
                onClick={() => setIsHintOpen(!isHintOpen)}
                className="-my-2.5 grid size-11 place-items-center rounded-control text-muted hover:text-primary print:hidden"
              >
                <Icon name="info" className="size-4" />
              </button>
            )}
          </div>
          <p className="text-sm text-muted">
            {formatCount(topics.length, ['навчальна тема', 'навчальні теми', 'навчальних тем'])}
          </p>
        </div>
        {isAssessed && (
          <p className="text-4xl leading-none font-bold tracking-tight text-primary tabular-nums">
            {formatShare(confirmedMatch)}
          </p>
        )}
      </div>
      {isAssessed && (
        <p id={hintId} className={`text-sm text-muted ${isHintOpen ? '' : 'hidden'}`}>
          Відсоток враховує важливість тем і частково досягнуті рівні. «Підтверджено» — це лише
          теми, у яких ви досягли потрібного рівня.
        </p>
      )}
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

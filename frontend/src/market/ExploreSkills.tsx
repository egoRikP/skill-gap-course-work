import { useRef, useState, type RefObject } from 'react';
import { Button } from '../components/Button';
import { WarningNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { ShowAllButton } from '../components/ShowAllButton';
import { LoadError } from '../components/StateBox';
import { formatCount, formatFrequency, formatList, formatNumber } from '../format';
import { useApi } from '../useApi';
import { Bar, SkeletonBar } from './ShareBar';
import { SkillSearch } from './SkillSearch';
import type { SkillName, SkillSetAnalytics } from './types';

const VISIBLE_COMPANIONS = 5;

interface ExploreSkillsProps {
  skills: SkillName[];
  selected: SkillName[];
  onChange: (selected: SkillName[]) => void;
  /** Запит для вибраного набору; null — рахувати нічого. */
  path: string | null;
  panelRef: RefObject<HTMLElement | null>;
}

/** Пошук технологій із частотою набору та, окремим блоком, супутні технології. */
export function ExploreSkills({ skills, selected, onChange, path, panelRef }: ExploreSkillsProps) {
  const input = useRef<HTMLInputElement>(null);
  const state = useApi<SkillSetAnalytics>(path);
  const data = path !== null && state.status === 'success' ? state.data : undefined;

  return (
    <>
      <Panel ref={panelRef} aria-labelledby="explore-title" className="p-4 sm:p-5">
        <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
          <h2 id="explore-title" className="text-xl font-bold tracking-tight sm:text-2xl">
            Дослідіть технології
          </h2>
          {selected.length > 0 && (
            <Button
              variant="quiet"
              onClick={() => {
                onChange([]);
                input.current?.focus();
              }}
              className="-mr-3 px-3 text-muted"
            >
              Очистити
            </Button>
          )}
        </div>
        <SkillSearch skills={skills} selected={selected} onChange={onChange} inputRef={input} />
        {path !== null && (
          <div aria-busy={state.status === 'loading'} className="mt-3">
            {state.status === 'loading' && (
              <div className="grid min-h-36 content-center gap-4 rounded-control border border-line px-4">
                <SkeletonBar className="w-1/3" />
                <SkeletonBar />
              </div>
            )}
            {state.status === 'error' && (
              <LoadError title="Не вдалося порахувати спільні згадки" retry={state.retry} />
            )}
            <div role="status">{data && <Result data={data} selected={selected} />}</div>
          </div>
        )}
      </Panel>
      {data && data.vacancyCount > 0 && (
        <Companions key={path} data={data} selected={selected} />
      )}
    </>
  );
}

interface SkillSetProps {
  data: SkillSetAnalytics;
  selected: SkillName[];
}

/** Support набору. */
function Result({ data, selected }: SkillSetProps) {
  const { share, vacancyCount, sampleSize, minSampleSize } = data;
  const isSingle = selected.length === 1;
  if (share === null) return null;
  if (vacancyCount === 0) {
    return (
      <p className="rounded-control border border-line bg-canvas px-4 py-3 text-sm text-muted">
        {isSingle
          ? 'Цю технологію не згадано в жодній вакансії вибірки. Виберіть іншу або змініть фільтри.'
          : 'Ці технології не згадано разом у жодній вакансії вибірки. Приберіть одну з них або змініть фільтри.'}
      </p>
    );
  }
  return (
    <div className="grid gap-3">
      <div className="rounded-control border border-gap bg-tint p-4 text-muted-strong">
        <p className="text-sm break-words">{selected.map(({ name }) => name).join(' + ')}</p>
        <div className="mt-2 mb-3 grid grid-cols-2 gap-4 text-sm">
          <p>
            <strong className="block text-3xl font-bold tracking-tight text-primary tabular-nums sm:text-4xl">
              {formatFrequency(share)}
            </strong>{' '}
            {isSingle ? 'Частота згадування' : 'Спільна частота'}
          </p>
          <p>
            <span className="block">
              <strong className="text-3xl font-bold tracking-tight text-ink tabular-nums sm:text-4xl">
                {formatNumber(vacancyCount)}
              </strong>{' '}
              із {formatNumber(sampleSize)}
            </span>{' '}
            {isSingle ? 'Вакансій із технологією' : 'Вакансій із комбінацією'}
          </p>
        </div>
        <Bar share={share} trackClassName="bg-gap" />
      </div>
      {vacancyCount < minSampleSize && (
        <WarningNotice>
          Таких вакансій менше {minSampleSize}, тому частоти супутніх технологій можуть бути
          нестабільними.
        </WarningNotice>
      )}
    </div>
  );
}

/** Confidence кожної супутньої технології поруч із її загальною частотою. */
function Companions({ data, selected }: SkillSetProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { companions, vacancyCount } = data;
  const visible = isExpanded ? companions : companions.slice(0, VISIBLE_COMPANIONS);
  const legend = selected.length === 1 ? 'Із вибраною технологією' : 'Із комбінацією';

  return (
    <Panel aria-labelledby="companions-title" className="p-4 sm:p-5">
      <h2 id="companions-title" className="text-xl font-bold tracking-tight sm:text-2xl">
        Супутні технології
      </h2>
      <p className="mt-1 text-sm text-muted">
        {companions.length === 0
          ? 'Інших технологій у цих вакансіях не згадано.'
          : `Серед ${formatCount(vacancyCount, ['вакансії', 'вакансій', 'вакансій'])}, де згадано ${formatList(selected.map(({ name }) => name))}`}
      </p>
      {companions.length > 0 && (
        <>
          <p aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <Legend color="bg-primary">{legend}</Legend>
            <Legend color="bg-control">Загальна частота</Legend>
          </p>
          <ul id="companions" className="mt-4 grid gap-4 text-sm">
            {visible.map(({ key, name, confidence, share }) => (
              <li
                key={key}
                className="grid grid-cols-[84px_1fr_48px] items-center gap-3 sm:grid-cols-[104px_1fr_52px] sm:gap-4"
              >
                <span className="font-semibold break-words">{name}</span>
                <span className="grid gap-1">
                  <Bar share={confidence} />
                  <Bar share={share} className="h-1.5" fillClassName="bg-control" />
                </span>
                <span className="text-right leading-snug tabular-nums">
                  <span className="sr-only">{legend}: </span>
                  <span className="block font-semibold">{formatFrequency(confidence)}</span>
                  <span className="sr-only">Загальна частота: </span>
                  <span className="block text-muted">{formatFrequency(share)}</span>
                </span>
              </li>
            ))}
          </ul>
          {companions.length > VISIBLE_COMPANIONS && (
            <ShowAllButton
              isExpanded={isExpanded}
              setIsExpanded={setIsExpanded}
              controls="companions"
            />
          )}
        </>
      )}
    </Panel>
  );
}

function Legend({ color, children }: { color: string; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full ${color}`} />
      {children}
    </span>
  );
}

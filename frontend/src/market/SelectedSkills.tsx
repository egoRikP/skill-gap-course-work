import { useState } from 'react';
import { WarningNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { ShowAllButton } from '../components/ShowAllButton';
import { LoadError } from '../components/StateBox';
import { formatFrequency, formatList, formatNumber, formatVacancies } from '../format';
import { useApi } from '../useApi';
import { ShareBar, SkeletonBar } from './ShareBar';
import type { SkillName, SkillSetAnalytics } from './types';

const VISIBLE_COMPANIONS = 5;
const CELL = 'px-2 py-3 first:pl-4 last:pr-4 sm:first:pl-6 sm:last:pr-6';

/** Support вибраного набору та Confidence супутніх технологій. */
export function SelectedSkills({ path, selected }: { path: string; selected: SkillName[] }) {
  const state = useApi<SkillSetAnalytics>(path);
  const names = formatList(selected.map(({ name }) => name));
  const data = state.status === 'success' ? state.data : undefined;

  return (
    <Panel
      aria-labelledby="selected-title"
      aria-busy={state.status === 'loading'}
      className="overflow-hidden"
    >
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <h2 id="selected-title" className="text-xl font-bold tracking-tight break-words">
          {names}
        </h2>
        {state.status === 'loading' && <SkeletonBar className="mt-4 w-2/3" />}
        <div role="status">
          {data && <Support data={data} isSingle={selected.length === 1} />}
        </div>
        {data && data.vacancyCount > 0 && data.vacancyCount < data.minSampleSize && (
          <div className="mt-3">
            <WarningNotice>
              Таких вакансій менше {data.minSampleSize}, тому частки супутніх технологій можуть
              бути нестабільними.
            </WarningNotice>
          </div>
        )}
      </div>
      {state.status === 'error' && (
        <LoadError title="Не вдалося порахувати спільні згадки" retry={state.retry} />
      )}
      {data && data.vacancyCount > 0 && <Companions data={data} names={names} />}
    </Panel>
  );
}

function Support({ data, isSingle }: { data: SkillSetAnalytics; isSingle: boolean }) {
  if (data.share === null) return null;
  if (data.vacancyCount === 0) {
    return (
      <p className="mt-1 text-muted">
        {isSingle
          ? 'Цю технологію не згадано в жодній вакансії вибірки. Виберіть іншу або змініть фільтри.'
          : 'Ці технології не згадано разом у жодній вакансії вибірки. Приберіть одну з них або змініть фільтри.'}
      </p>
    );
  }
  return (
    <p className="mt-1 text-muted">
      {isSingle ? 'Згадується у ' : 'Згадуються разом у '}
      <strong className="text-lg font-bold text-primary tabular-nums">
        {formatFrequency(data.share)}
      </strong>{' '}
      вакансій: {formatNumber(data.vacancyCount)} з {formatNumber(data.sampleSize)}
    </p>
  );
}

function Companions({ data, names }: { data: SkillSetAnalytics; names: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { companions, vacancyCount } = data;
  if (companions.length === 0) {
    return (
      <p className="border-t border-line px-4 py-4 text-sm text-muted sm:px-6">
        Інших технологій у цих вакансіях не згадано.
      </p>
    );
  }
  const visible = isExpanded ? companions : companions.slice(0, VISIBLE_COMPANIONS);
  return (
    <>
      <div className="border-t border-line px-4 pt-4 pb-3 sm:px-6">
        <h3 className="font-semibold">Супутні технології</h3>
        <p className="mt-0.5 text-sm text-muted">
          Що ще згадують у {vacancyCount === 1 ? 'вакансії' : 'вакансіях'}, де є {names} (
          {formatVacancies(vacancyCount)}).
        </p>
      </div>
      <table id="companions-table" className="w-full table-fixed text-left text-sm">
        <thead className="border-y border-line bg-canvas text-xs text-muted">
          <tr>
            <th scope="col" className={`${CELL} w-[34%] font-semibold sm:w-[28%]`}>
              Технологія
            </th>
            <th scope="col" aria-sort="descending" className={`${CELL} font-semibold`}>
              Разом із вибраним
            </th>
            <th scope="col" className={`${CELL} w-[27%] text-right font-semibold sm:w-[24%]`}>
              Серед усіх вакансій
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {visible.map(({ key, name, confidence, share }) => (
            <tr key={key}>
              <th scope="row" className={`${CELL} font-semibold break-words`}>
                {name}
              </th>
              <td className={CELL}>
                <ShareBar share={confidence} />
              </td>
              <td className={`${CELL} text-right text-muted tabular-nums`}>
                {formatFrequency(share)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {companions.length > VISIBLE_COMPANIONS && (
        <div className="border-t border-line p-2 text-center">
          <ShowAllButton
            isExpanded={isExpanded}
            setIsExpanded={setIsExpanded}
            label={`Показати всі (${companions.length})`}
            controls="companions-table"
          />
        </div>
      )}
    </>
  );
}

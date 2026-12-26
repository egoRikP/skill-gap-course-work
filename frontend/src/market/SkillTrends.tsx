import { useState } from 'react';
import { WarningNotice } from '../components/Notice';
import { LoadError, StateBox } from '../components/StateBox';
import { formatFrequency, formatList, formatMonths, formatNumber, formatVacancies } from '../format';
import type { ApiState } from '../useApi';
import { SkeletonBar } from './ShareBar';
import { SkillSearch } from './SkillSearch';
import { SERIES, TrendChart, type Series } from './TrendChart';
import type { SkillName, SkillTrends as SkillTrendsData } from './types';

/** Стільки ліній ще легко розрізнити; таке саме обмеження має сервер. */
export const MAX_TRENDS = SERIES.length;

interface SkillTrendsProps {
  skills: SkillName[];
  /** Вибір спільний з аналізом комбінацій, тож може бути довшим за MAX_TRENDS. */
  selected: SkillName[];
  onChange: (selected: SkillName[]) => void;
  state: ApiState<SkillTrendsData>;
}

/** Порівняння частот вибраних технологій за роками. */
export function SkillTrends({ skills, selected, onChange, state }: SkillTrendsProps) {
  const compared = selected.slice(0, MAX_TRENDS);
  const data = state.status === 'success' ? state.data : undefined;

  // Колір належить технології: якщо прибрати одну, решта своїх не змінює.
  const [slots, setSlots] = useState<string[]>([]);
  const nextSlots = data ? assignSlots(slots, data.skills) : slots;
  if (nextSlots.join() !== slots.join()) setSlots(nextSlots);

  return (
    <>
      <SkillSearch
        skills={skills}
        selected={compared}
        onChange={onChange}
        limit={MAX_TRENDS}
        hint={`Показано найчастіші технології вибірки. Виберіть до ${MAX_TRENDS} технологій, щоб порівняти їх.`}
      />
      {selected.length > MAX_TRENDS && (
        <p className="mt-2 text-sm text-muted">
          Порівнюємо перші {MAX_TRENDS} з {selected.length} вибраних технологій.
        </p>
      )}
      <section aria-labelledby="trends-title" aria-busy={state.status === 'loading'} className="mt-6">
        <h2 id="trends-title" className="text-xl font-bold tracking-tight sm:text-2xl">
          Частота згадування за роками
        </h2>
        <p className="mt-1 text-sm text-muted">
          Частка вакансій кожного року, у яких згадано технологію.
        </p>
        {state.status === 'loading' && (
          <div className="mt-4 grid h-72 content-center gap-6 rounded-control border border-line px-4">
            <SkeletonBar className="w-2/3" />
            <SkeletonBar />
            <SkeletonBar className="w-1/2" />
          </div>
        )}
        {state.status === 'error' && (
          <LoadError title="Не вдалося завантажити динаміку" retry={state.retry} />
        )}
        {data && <Result data={data} slots={nextSlots} />}
      </section>
    </>
  );
}

function Result({ data, slots }: { data: SkillTrendsData; slots: string[] }) {
  if (data.sampleSize === 0 || data.skills.length === 0) {
    return (
      <StateBox
        heading="h2"
        icon="inbox"
        title="Немає даних для динаміки"
        message={
          data.sampleSize === 0
            ? 'У цій вибірці немає вакансій із датою публікації. Змініть професію або рівень.'
            : 'У вакансіях цієї вибірки не згадано жодної технології. Змініть професію або рівень.'
        }
      />
    );
  }
  const series = new Map(data.skills.map(({ key }) => [key, SERIES[slots.indexOf(key)]!]));
  return (
    <>
      <SampleWarning data={data} />
      <TrendChart data={data} series={series} />
      <TrendTable data={data} series={series} />
      <Notes data={data} />
    </>
  );
}

/** Точні значення графіка; розмір вибірки стоїть під частотами свого року. */
function TrendTable({
  data: { skills, years, minSampleSize },
  series,
}: {
  data: SkillTrendsData;
  series: Map<string, Series>;
}) {
  return (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full text-right text-sm tabular-nums">
        <caption className="sr-only">Частота згадування та розмір вибірки за роками</caption>
        <thead>
          <tr className="text-muted">
            <th scope="col" className="py-2 pr-3 text-left font-semibold">
              Технологія
            </th>
            {years.map(({ year, isPartial }) => (
              <th key={year} scope="col" className="px-1 py-2 font-semibold">
                {year}
                {isPartial && '*'}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {skills.map(({ key, name }, order) => (
            <tr key={key} className="border-t border-line">
              <th scope="row" className="py-2.5 pr-1 text-left font-semibold">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`size-2.5 shrink-0 rounded-full ${series.get(key)!.fill}`}
                  />
                  {name}
                </span>
              </th>
              {years.map(({ year, skills: values }) => {
                const { share } = values[order]!;
                return (
                  <td key={year} className="px-1 py-2.5 whitespace-nowrap">
                    {share === null ? <NoData /> : formatFrequency(share)}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="border-t border-line align-top text-muted">
            <th scope="row" className="py-2.5 pr-3 text-left font-normal">
              Вакансій у вибірці
            </th>
            {years.map(({ year, sampleSize }) => (
              <td key={year} className="px-1 py-2.5">
                {formatNumber(sampleSize)}
                {sampleSize > 0 && sampleSize < minSampleSize && (
                  <span className="block text-warning">мало даних</span>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function NoData() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">немає даних</span>
    </>
  );
}

/** Стоїть над графіком: інакше випадкову зміну малої вибірки легко прийняти за тенденцію. */
function SampleWarning({ data: { years, minSampleSize } }: { data: SkillTrendsData }) {
  const small = years.filter(({ sampleSize }) => sampleSize > 0 && sampleSize < minSampleSize);
  const reliableCount = years.filter(({ sampleSize }) => sampleSize >= minSampleSize).length;
  if (small.length === 0 && reliableCount >= 2) return null;
  return (
    <div className="my-3 text-sm">
      <WarningNotice>
        <strong className="block font-semibold">
          {reliableCount < 2 ? 'Недостатньо даних для висновку про динаміку' : 'Мала вибірка'}
        </strong>
        {small.length > 0 &&
          `Менше ${minSampleSize} вакансій за рік: ${formatList(
            small.map(({ year, sampleSize }) => `${year} (${formatNumber(sampleSize)})`),
          )}. Ці частоти нестабільні, тому на графіку вони мають порожні маркери й пунктир. `}
        {reliableCount < 2 &&
          `Щоб порівнювати роки, потрібно хоча б два з вибіркою від ${minSampleSize} вакансій.`}
      </WarningNotice>
    </div>
  );
}

/** Пояснення до позначок графіка й таблиці. */
function Notes({ data: { years, undatedCount } }: { data: SkillTrendsData }) {
  const partial = years.filter(({ isPartial }) => isPartial);
  const hasNoData = years.some(({ sampleSize }) => sampleSize === 0);

  return (
    <div className="mt-3 grid gap-3 text-sm text-muted">
      {partial.length > 0 && (
        <WarningNotice>
          <strong className="block font-semibold">
            * {partial.length === 1 ? 'Неповний рік' : 'Неповні роки'}
          </strong>
          Набір даних охоплює не всі місяці:{' '}
          {formatList(
            partial.map(({ year, coveredMonths }) => `${year} (${formatMonths(coveredMonths)})`),
          )}
          .
        </WarningNotice>
      )}
      {hasNoData && (
        <p>«—» — вакансій за цей рік немає. 0% — вакансії є, але технологію в них не згадано.</p>
      )}
      {undatedCount > 0 && (
        <p>Не враховано без дати публікації: {formatVacancies(undatedCount)}.</p>
      )}
    </div>
  );
}

/** Зберігає місця технологій, які лишилися, а нові ставить на вільні. Порожнє місце — ''. */
function assignSlots(slots: string[], skills: SkillName[]): string[] {
  const keys = skills.map(({ key }) => key);
  const next = SERIES.map((_, index) => (keys.includes(slots[index]!) ? slots[index]! : ''));
  for (const key of keys) {
    if (!next.includes(key)) next[next.indexOf('')] = key;
  }
  return next;
}

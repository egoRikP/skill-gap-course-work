import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { GoalAction } from '../career/GoalAction';
import { Button } from '../components/Button';
import { Combobox } from '../components/Combobox';
import { Icon } from '../components/Icon';
import { WRAP } from '../components/Layout';
import { WarningNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { Select } from '../components/Select';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { Tabs } from '../components/Tabs';
import { formatPeriod, formatSources, formatVacancies } from '../format';
import { SkeletonBar } from '../market/ShareBar';
import { ExploreSkills } from '../market/ExploreSkills';
import { MarketOverview } from '../market/MarketOverview';
import { MAX_TRENDS, SkillTrends } from '../market/SkillTrends';
import {
  analyticsPath,
  combinationsPath,
  LEVEL_NAMES,
  trendsPath,
  type Level,
  type MarketAnalytics,
  type ProfessionOption,
  type SkillName,
  type SkillTrends as SkillTrendsData,
} from '../market/types';
import { useApi } from '../useApi';

/** Скільки готових комбінацій пропонуємо, доки нічого не вибрано. */
const SUGGESTION_COUNT = 3;

const VIEWS = [
  { key: 'overview', label: 'Огляд ринку' },
  { key: 'combinations', label: 'Аналіз комбінацій' },
  { key: 'trends', label: 'Динаміка' },
] as const;
type View = (typeof VIEWS)[number]['key'];

type Professions = [ProfessionOption, ...ProfessionOption[]];

export function AnalyticsPage() {
  return (
    <div className={`${WRAP} py-4 sm:py-7`}>
      <title>Аналітика вакансій — Skill-Gap</title>
      <PageHeading title="Аналітика вакансій" />
      {/* На телефоні місце потрібне результатам, а не вступу. */}
      <p className="-mt-4 mb-6 text-base text-muted max-sm:hidden">
        Досліджуйте вимоги ринку до технічних навичок.
      </p>
      <AnalyticsLoader />
    </div>
  );
}

function AnalyticsLoader() {
  const state = useApi<{ professions: ProfessionOption[] }>('/market/professions');

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return (
      <Panel>
        <LoadError title="Не вдалося завантажити аналітику" retry={state.retry} />
      </Panel>
    );
  }
  const [first, ...rest] = state.data.professions;
  if (!first) {
    return (
      <Panel>
        <StateBox
          heading="h2"
          icon="inbox"
          title="Даних ще немає"
          message="Вибірку вакансій ще не завантажено. Завітайте пізніше."
        />
      </Panel>
    );
  }
  return <Analytics professions={[first, ...rest]} />;
}

/** Фільтри й розділ живуть в адресі, тож посилання відкриває ту саму вибірку. Некоректні ігноруємо. */
function readFilters(params: URLSearchParams, professions: Professions) {
  const profession =
    professions.find(({ key }) => key === params.get('profession')) ?? professions[0];
  const { levels, years } = profession;
  const level: Level =
    levels.find((item) => item === params.get('level')) ??
    (levels.includes('JUNIOR') ? 'JUNIOR' : 'TRAINEE');
  const year = years.map(String).find((item) => item === params.get('year')) ?? '';
  const keys = new Set(params.get('skills')?.split(','));
  // Порядок з адреси — це порядок вибору.
  const skills = [...keys].flatMap(
    (key) => profession.skills.find((skill) => skill.key === key) ?? [],
  );
  const view: View = VIEWS.find(({ key }) => key === params.get('view'))?.key ?? 'overview';
  return { profession, level, year, skills, view };
}

function Analytics({ professions }: { professions: Professions }) {
  const [params, setParams] = useSearchParams();
  const { profession, level, year, skills, view } = readFilters(params, professions);
  const sample = { profession: profession.key, level, ...(year && { year }) };
  // Динаміка охоплює всі роки, тож має власну вибірку; рік в адресі чекає на інші розділи.
  const isTrends = view === 'trends';
  const state = useApi<MarketAnalytics>(isTrends ? null : analyticsPath(sample));
  const trends = useApi<SkillTrendsData>(
    isTrends
      ? trendsPath(
          sample,
          skills.slice(0, MAX_TRENDS).map(({ key }) => key),
        )
      : null,
  );

  const change = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const resetFilters = () => change({ profession: '', level: '', ...(!isTrends && { year: '' }) });
  const skillsParam = (selected: SkillName[]) => selected.map(({ key }) => key).join(',');
  const hasFilters = ['profession', 'level', ...(isTrends ? [] : ['year'])].some((name) =>
    params.has(name),
  );

  const data = state.status === 'success' ? state.data : undefined;
  const isEmpty = data?.sampleSize === 0;
  const sampleState = isTrends ? trends : state;
  const profile = profession.profiles.find((item) => item.level === level);
  const learnable = new Set(profile?.skills);

  return (
    <div className="grid gap-4">
      <Panel aria-label="Фільтри аналітики" className="p-4 sm:p-5">
        <div className="grid grid-cols-[2fr_3fr] gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="col-span-2 sm:col-span-1">
            <Combobox
              label="Професія"
              value={profession}
              options={professions}
              emptyText="Такої професії немає"
              onChange={({ key }) => change({ profession: key })}
            />
          </div>
          <Select
            label="Рівень"
            value={level}
            onChange={(value) => change({ level: value })}
            options={profession.levels.map((item) => ({
              value: item,
              label: LEVEL_NAMES[item],
            }))}
          />
          <div className="relative min-w-0">
            <Select
              label="Період"
              value={isTrends ? '' : year}
              disabled={isTrends}
              hint={isTrends ? 'Динаміка охоплює всі роки' : undefined}
              onChange={(value) => change({ year: value })}
              options={[
                { value: '', label: 'Увесь період' },
                ...profession.years.map((item) => ({
                  value: String(item),
                  label: `${item} рік`,
                })),
              ]}
            />
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="absolute -top-2 right-0 flex min-h-9 items-center gap-1 rounded-control text-sm font-semibold text-muted hover:text-primary"
              >
                <Icon name="reset" className="size-3.5" /> Скинути
              </button>
            )}
          </div>
        </div>
        <SampleInfo
          data={sampleState.status === 'success' ? sampleState.data : undefined}
          hasError={sampleState.status === 'error'}
        >
          <GoalAction target={{ profession, level }} isAvailable={profile !== undefined} />
        </SampleInfo>
      </Panel>

      {data && !isEmpty && data.sampleSize < data.minSampleSize && (
        <WarningNotice>
          <strong className="block font-semibold">Недостатня вибірка</strong>
          Проаналізовано менше {data.minSampleSize} вакансій, тому частоти можуть бути
          нестабільними. Оберіть довший період або інший рівень.
        </WarningNotice>
      )}

      {isEmpty ? (
        <Panel>
          <StateBox
            heading="h2"
            icon="inbox"
            title="Немає вакансій за вибраними параметрами"
            message="Змініть рівень або період, щоб переглянути іншу вибірку."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                Скинути фільтри
              </Button>
            }
          />
        </Panel>
      ) : (
        <Panel className="px-4 pt-2 pb-4 sm:px-5 sm:pb-5">
          <Tabs
            id="view"
            label="Розділи аналітики"
            tabs={VIEWS}
            value={view}
            onChange={(key) => change({ view: key === 'overview' ? '' : key })}
            variant="line"
          />
          <div role="tabpanel" id="view-panel" aria-labelledby={`view-${view}`} className="pt-3 sm:pt-5">
            {isTrends ? (
              <SkillTrends
                skills={profession.skills}
                selected={skills}
                state={trends}
                onChange={(selected) => change({ skills: skillsParam(selected) })}
              />
            ) : view === 'combinations' ? (
              <ExploreSkills
                skills={profession.skills}
                selected={skills}
                learnable={learnable}
                suggestions={data?.pairs.slice(0, SUGGESTION_COUNT)}
                onChange={(selected) => change({ skills: skillsParam(selected) })}
                path={
                  skills.length > 0
                    ? combinationsPath(
                        sample,
                        skills.map(({ key }) => key),
                      )
                    : null
                }
              />
            ) : state.status === 'error' ? (
              <LoadError title="Не вдалося завантажити аналітику" retry={state.retry} />
            ) : (
              <MarketOverview
                data={data}
                learnable={learnable}
                onSelect={(selected) => {
                  change({
                    skills: skillsParam(selected),
                    view: 'combinations',
                  });
                  // Натиснута картка зникає, тож фокус переходить на відкритий розділ.
                  document.getElementById('view-combinations')?.focus();
                }}
              />
            )}
          </div>
        </Panel>
      )}
      <Explanation />
    </div>
  );
}

/** Розмір, джерело й період вибірки; застереження про дані відкриває кнопка. */
function SampleInfo({
  data,
  hasError,
  children,
}: {
  data?: Pick<MarketAnalytics, 'sampleSize' | 'sources' | 'period'>;
  hasError: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const placeholder = hasError ? '—' : <SkeletonBar className="my-2 w-32" />;
  return (
    // На телефоні кнопка цілі стоїть поруч з обсягом, а на ширшому екрані — праворуч від періоду.
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 sm:mt-4 sm:pt-4">
      <p role="status" className="mr-auto text-xl font-bold tracking-tight sm:-order-2 sm:mr-0">
        <span className="sr-only">Обсяг вибірки: </span>
        {data ? formatVacancies(data.sampleSize) : placeholder}
      </p>
      {children}
      <div className="flex min-h-8 items-center text-sm text-muted max-sm:w-full sm:-order-1 sm:mr-auto">
        <p>
          <span className="sr-only">Джерело й період: </span>
          {data ? describeOrigin(data) : placeholder}
        </p>
        <button
          type="button"
          aria-label="Про дані"
          aria-expanded={isOpen}
          aria-controls="sample-note"
          onClick={() => setIsOpen(!isOpen)}
          className="-my-3 grid size-11 shrink-0 place-items-center rounded-control hover:text-primary"
        >
          <Icon name="info" className="size-4" />
        </button>
      </div>
      <p id="sample-note" hidden={!isOpen} className="w-full text-sm text-muted">
        Дані описують лише вказані джерело й період, а не весь ринок. Враховано лише вакансії, опис
        яких успішно опрацьовано.
      </p>
    </div>
  );
}

/** «Stapply, січень 2025 – грудень 2026» */
function describeOrigin({ sources, period }: Pick<MarketAnalytics, 'sources' | 'period'>): string {
  return [formatSources(sources), period && formatPeriod(period)].filter(Boolean).join(', ') || '—';
}

function Explanation() {
  return (
    <details className="text-sm text-muted">
      <summary className="mx-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 font-semibold hover:text-primary [&::-webkit-details-marker]:hidden">
        <Icon name="info" className="size-4" /> Як розраховуються показники?
      </summary>
      <div className="mx-auto grid max-w-3xl gap-2 pt-1 pb-1">
        <p>
          <strong className="font-semibold text-ink">Частота згадування (Support)</strong> — частка
          всіх вакансій вибірки, у яких згадано технологію або всі технології комбінації.
        </p>
        <p>
          <strong className="font-semibold text-ink">Частота із комбінацією (Confidence)</strong> —
          частка лише серед вакансій, де вже є вибрані технології. Для порівняння поруч подаємо
          частоту в загальній вибірці.
        </p>
        <p>
          Наприклад, Sass зараховуємо і як CSS. Тому серед вакансій із Sass CSS має 100%, хоча разом
          їх згадує лише частина всіх вакансій. Angular охоплює і AngularJS.
        </p>
        <p>
          <strong className="font-semibold text-ink">Динаміка</strong> — Support окремо для кожного
          року публікації. Невелика різниця між роками може бути випадковою, особливо в малих
          вибірках.
        </p>
        <p>
          Спільна згадка не означає, що потрібні всі технології: часто їх перелічують як варіанти,
          наприклад «React, Angular або Vue».
        </p>
      </div>
    </details>
  );
}

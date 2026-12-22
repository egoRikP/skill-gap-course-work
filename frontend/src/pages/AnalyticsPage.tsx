import { useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { WRAP } from '../components/Layout';
import { WarningNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { Select } from '../components/Select';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { formatCount, formatPeriod, formatSources, formatVacancies } from '../format';
import { CombinationsList } from '../market/CombinationsList';
import { SelectedSkills } from '../market/SelectedSkills';
import { SkillSearch } from '../market/SkillSearch';
import { SkillsTable } from '../market/SkillsTable';
import {
  analyticsPath,
  combinationsPath,
  LEVEL_NAMES,
  type Level,
  type MarketAnalytics,
  type ProfessionOption,
  type SkillName,
} from '../market/types';
import { useApi } from '../useApi';

type Professions = [ProfessionOption, ...ProfessionOption[]];

export function AnalyticsPage() {
  return (
    <div className={`${WRAP} py-7 sm:py-10`}>
      <title>Аналітика вакансій — Skill-Gap</title>
      <PageHeading
        title="Аналітика вакансій"
        intro="Які технології найчастіше згадують у вакансіях і які з них трапляються разом."
      />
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

/** Фільтри живуть в адресі, тож посилання відкриває ту саму вибірку. Некоректні ігноруємо. */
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
  const skills = [...keys].flatMap((key) => profession.skills.find((skill) => skill.key === key) ?? []);
  return { profession, level, year, skills };
}

function Analytics({ professions }: { professions: Professions }) {
  const [params, setParams] = useSearchParams();
  const results = useRef<HTMLDivElement>(null);
  const { profession, level, year, skills } = readFilters(params, professions);
  const sample = { profession: profession.key, level, ...(year && { year }) };
  const state = useApi<MarketAnalytics>(analyticsPath(sample));

  const change = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const resetFilters = () => change({ profession: '', level: '', year: '' });
  const selectSkills = (selected: SkillName[]) =>
    change({ skills: selected.map(({ key }) => key).join(',') });

  const data = state.status === 'success' ? state.data : undefined;
  const hasSample = data !== undefined && data.sampleSize > 0;
  const isEmpty = data !== undefined && !hasSample;
  const sampleName = `${profession.name} · ${LEVEL_NAMES[level]}`;

  return (
    <>
      <Panel aria-label="Пошук технологій" className="p-4 sm:p-5">
        <SkillSearch skills={profession.skills} selected={skills} onChange={selectSkills} />
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-[256px_minmax(0,1fr)] lg:items-start">
        <aside aria-label="Вибірка вакансій" className="grid gap-4 lg:sticky lg:top-[82px]">
          <Filters summary={[sampleName, year && `${year} рік`].filter(Boolean).join(' · ')}>
            <Select
              label="Професія"
              value={profession.key}
              onChange={(value) => change({ profession: value })}
              options={professions.map(({ key, name }) => ({ value: key, label: name }))}
            />
            <Select
              label="Професійний рівень"
              value={level}
              onChange={(value) => change({ level: value })}
              options={profession.levels.map((item) => ({ value: item, label: LEVEL_NAMES[item] }))}
            />
            <Select
              label="Період"
              value={year}
              onChange={(value) => change({ year: value })}
              options={[
                { value: '', label: 'Увесь період' },
                ...profession.years.map((item) => ({ value: String(item), label: `${item} рік` })),
              ]}
            />
            <Button
              variant="quiet"
              disabled={!['profession', 'level', 'year'].some((name) => params.has(name))}
              onClick={resetFilters}
              className="justify-self-start"
            >
              <Icon name="reset" className="size-4" /> Скинути
            </Button>
          </Filters>
          <SampleInfo data={data} />
        </aside>

        <div ref={results} className="grid min-w-0 gap-4">
          {skills.length > 0 && !isEmpty && (
            <SelectedSkills
              path={combinationsPath(
                sample,
                skills.map(({ key }) => key),
              )}
              selected={skills}
            />
          )}
          {hasSample && data.sampleSize < data.minSampleSize && (
            <WarningNotice>
              <strong className="block font-semibold">Недостатня вибірка</strong>
              Проаналізовано менше {data.minSampleSize} вакансій, тому частоти можуть бути
              нестабільними. Оберіть довший період або інший рівень.
            </WarningNotice>
          )}
          {state.status === 'error' && (
            <Panel>
              <LoadError title="Не вдалося завантажити аналітику" retry={state.retry} />
            </Panel>
          )}
          {isEmpty && (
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
          )}
          {(state.status === 'loading' || hasSample) && (
            <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
              <Ranking
                id="skills-title"
                title="Затребувані навички"
                note={
                  data
                    ? `${sampleName} · ${formatCount(data.skills.length, ['навичка', 'навички', 'навичок'])}`
                    : sampleName
                }
                isLoading={!data}
              >
                <SkillsTable skills={data?.skills} />
              </Ranking>
              <Ranking
                id="combinations-title"
                title="Популярні комбінації"
                note="Натисніть, щоб побачити супутні технології"
                isLoading={!data}
              >
                <CombinationsList
                  combinations={data}
                  onSelect={(selected) => {
                    selectSkills(selected);
                    results.current?.scrollIntoView({ block: 'start' });
                  }}
                />
              </Ranking>
            </div>
          )}
          {hasSample && <Explanation />}
        </div>
      </div>
    </>
  );
}

/** На вузьких екранах фільтри згорнуто, а кнопка показує поточний вибір. */
function Filters({ summary, children }: { summary: string; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Panel aria-label="Фільтри аналітики" className="p-2 lg:p-5">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="filters"
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-2 text-left text-sm sm:px-3 lg:hidden"
      >
        <span className="min-w-0">
          <span className="font-semibold">Фільтри:</span> {summary}
        </span>
        <Icon
          name="down"
          className={`size-4 text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      <div
        id="filters"
        className={`${isOpen ? 'grid' : 'hidden'} gap-3 p-2 sm:grid-cols-3 sm:px-3 lg:grid lg:grid-cols-1 lg:gap-4 lg:p-0`}
      >
        {children}
      </div>
    </Panel>
  );
}

function SampleInfo({ data }: { data?: MarketAnalytics }) {
  const hasSample = data !== undefined && data.sampleSize > 0;
  const rows = [
    ['Опрацьовано', data ? formatVacancies(data.sampleSize) : '—'],
    ['Джерело', hasSample ? formatSources(data.sources) : '—'],
    ['Період публікації', data?.period ? formatPeriod(data.period) : '—'],
  ];
  return (
    <Panel aria-labelledby="sample-title" className="p-4 sm:px-5">
      <h2 id="sample-title" className="font-semibold">
        Про вибірку
      </h2>
      <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-1">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted">
        Дані історичні й не описують поточний ринок.
      </p>
      <p role="status" className="sr-only">
        {data && `У вибірці ${formatVacancies(data.sampleSize)}`}
      </p>
    </Panel>
  );
}

interface RankingProps {
  id: string;
  title: string;
  note: string;
  isLoading: boolean;
  children: ReactNode;
}

function Ranking({ id, title, note, isLoading, children }: RankingProps) {
  return (
    <Panel aria-labelledby={id} aria-busy={isLoading} className="overflow-hidden">
      <div className="px-4 py-4 sm:px-6">
        <h2 id={id} className="text-xl font-bold tracking-tight">
          {title}
        </h2>
        <p className="mt-1 text-sm text-muted">{note}</p>
      </div>
      {children}
    </Panel>
  );
}

function Explanation() {
  return (
    <details className="text-sm text-muted">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold hover:text-primary">
        Як читати ці показники?
      </summary>
      <div className="grid max-w-3xl gap-2 pb-1">
        <p>
          <strong className="font-semibold text-ink">Частота (Support)</strong> — частка всіх
          вакансій вибірки, у яких згадано технологію або всі технології комбінації.
        </p>
        <p>
          <strong className="font-semibold text-ink">Разом із вибраним (Confidence)</strong> —
          частка лише серед вакансій, де вже є вибрані технології. Порівнюйте її зі стовпцем «Серед
          усіх вакансій»: якщо числа близькі, технологію просто часто згадують усюди.
        </p>
        <p>
          Наприклад, Sass зараховуємо і як CSS. Тому серед вакансій із Sass CSS має 100%, хоча
          разом їх згадує лише частина всіх вакансій. Angular охоплює і AngularJS.
        </p>
        <p>
          Спільна згадка не означає, що потрібні всі технології: часто їх перелічують як варіанти,
          наприклад «React, Angular або Vue».
        </p>
      </div>
    </details>
  );
}

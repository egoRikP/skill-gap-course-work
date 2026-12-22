import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { Combobox } from '../components/Combobox';
import { Icon } from '../components/Icon';
import { NARROW_WRAP } from '../components/Layout';
import { WarningNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { Select } from '../components/Select';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { formatPeriod, formatSources, formatVacancies } from '../format';
import { ExploreSkills } from '../market/ExploreSkills';
import { MarketOverview } from '../market/MarketOverview';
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
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <title>Аналітика вакансій — Skill-Gap</title>
      <PageHeading
        title="Аналітика вакансій"
        intro="Досліджуйте затребувані навички та комбінації технологій."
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
  const explore = useRef<HTMLElement>(null);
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
  const isEmpty = data?.sampleSize === 0;

  return (
    <div className="grid gap-4">
      <Panel aria-labelledby="filters-title" className="p-4 sm:p-5">
        <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
          <h2 id="filters-title" className="flex items-center gap-2 font-semibold">
            <Icon name="settings" className="size-5 text-primary" /> Фільтри аналітики
          </h2>
          <Button
            variant="quiet"
            disabled={!['profession', 'level', 'year'].some((name) => params.has(name))}
            onClick={resetFilters}
            className="-mr-3 px-3 text-muted"
          >
            Скинути
          </Button>
        </div>
        <div className="grid grid-cols-[2fr_3fr] gap-3 sm:grid-cols-3">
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
        </div>
        <SampleInfo data={data} />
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
        <>
          <ExploreSkills
            panelRef={explore}
            skills={profession.skills}
            selected={skills}
            onChange={selectSkills}
            path={
              skills.length > 0
                ? combinationsPath(
                    sample,
                    skills.map(({ key }) => key),
                  )
                : null
            }
          />
          {state.status === 'error' ? (
            <Panel>
              <LoadError title="Не вдалося завантажити аналітику" retry={state.retry} />
            </Panel>
          ) : (
            <MarketOverview
              sampleName={`${profession.name} · ${LEVEL_NAMES[level]}`}
              data={data}
              onSelect={(selected) => {
                selectSkills(selected);
                explore.current?.scrollIntoView({ block: 'start' });
              }}
            />
          )}
          <Explanation />
        </>
      )}
    </div>
  );
}

/** Розмір, джерело й період вибірки; застереження про дані відкриває кнопка. */
function SampleInfo({ data }: { data?: MarketAnalytics }) {
  const [isOpen, setIsOpen] = useState(false);
  const origin = data
    ? [formatSources(data.sources), data.period && formatPeriod(data.period)].filter(Boolean)
    : [];
  return (
    <div className="mt-3 rounded-control bg-canvas px-3 py-1 text-sm text-muted sm:px-4">
      <div className="flex min-h-11 items-center gap-2.5">
        <Icon name="database" className="size-4.5 text-primary" />
        <p role="status" className="min-w-0">
          <strong className="font-semibold text-ink">
            {data ? formatVacancies(data.sampleSize) : 'Завантаження…'}
          </strong>
          {origin.length > 0 && ` · ${origin.join(' · ')}`}
        </p>
        <button
          type="button"
          aria-label="Про дані"
          aria-expanded={isOpen}
          aria-controls="sample-note"
          onClick={() => setIsOpen(!isOpen)}
          className="grid size-11 shrink-0 place-items-center rounded-control hover:text-primary"
        >
          <Icon name="info" className="size-4" />
        </button>
      </div>
      <p id="sample-note" hidden={!isOpen} className="pb-2.5">
        Дані історичні й не описують поточний ринок. Враховано лише вакансії, опис яких успішно
        опрацьовано.
      </p>
    </div>
  );
}

function Explanation() {
  return (
    <details className="text-sm text-muted">
      <summary className="mx-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 font-semibold hover:text-primary [&::-webkit-details-marker]:hidden">
        <Icon name="info" className="size-4" /> Як розраховуються показники?
      </summary>
      <div className="grid gap-2 pt-1 pb-1">
        <p>
          <strong className="font-semibold text-ink">Частота згадування (Support)</strong> — частка
          всіх вакансій вибірки, у яких згадано технологію або всі технології комбінації.
        </p>
        <p>
          <strong className="font-semibold text-ink">Частота із комбінацією (Confidence)</strong> —
          частка лише серед вакансій, де вже є вибрані технології. Порівнюйте її із загальною
          частотою: якщо числа близькі, технологію просто часто згадують усюди.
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

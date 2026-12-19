import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { CtaBanner } from '../components/CtaBanner';
import { Icon, type IconName } from '../components/Icon';
import { WRAP } from '../components/Layout';
import { WarningNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { Select } from '../components/Select';
import { LoadingState, StateBox } from '../components/StateBox';
import { formatCount, formatNumber, formatPeriod, formatVacancies } from '../format';
import { SkillsTable } from '../market/SkillsTable';
import {
  analyticsPath,
  LEVEL_NAMES,
  type Level,
  type MarketAnalytics,
  type ProfessionOption,
} from '../market/types';
import { useApi } from '../useApi';

const SOURCE_NAMES: Record<string, string> = { 'djinni-recruitment-english': 'Djinni' };

type Professions = [ProfessionOption, ...ProfessionOption[]];

export function AnalyticsPage() {
  const isGuest = useAuth().session.status === 'guest';

  return (
    <div className={`${WRAP} py-7 sm:py-10`}>
      <title>Аналітика ринку — Skill-Gap</title>
      <PageHeading
        title="Аналітика ринку"
        intro="Які технічні навички найчастіше згадують в історичній вибірці вакансій."
      />
      <AnalyticsLoader />
      {isGuest && (
        <div className="mt-5">
          <CtaBanner title="А яких навичок бракує саме вам?" action="Розпочати" />
        </div>
      )}
    </div>
  );
}

function AnalyticsLoader() {
  const state = useApi<{ professions: ProfessionOption[] }>('/market/professions');

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return (
      <Panel>
        <LoadError retry={state.retry} />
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
  return { profession, level, year };
}

function Analytics({ professions }: { professions: Professions }) {
  const [params, setParams] = useSearchParams();
  const { profession, level, year } = readFilters(params, professions);
  const state = useApi<MarketAnalytics>(
    analyticsPath({ profession: profession.key, level, ...(year && { year }) }),
  );

  const navigation = { replace: true, preventScrollReset: true };
  const reset = () => setParams({}, navigation);
  const change = (name: string) => (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, navigation);
  };

  const data = state.status === 'success' ? state.data : undefined;
  const hasSample = data !== undefined && data.sampleSize > 0;

  return (
    <>
      <Panel
        aria-label="Фільтри аналітики"
        className="grid gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:px-5 lg:grid-cols-[1.2fr_.8fr_1fr_auto] lg:items-end"
      >
        <Select
          label="Професія"
          value={profession.key}
          onChange={change('profession')}
          options={professions.map(({ key, name }) => ({ value: key, label: name }))}
        />
        <Select
          label="Професійний рівень"
          value={level}
          onChange={change('level')}
          options={profession.levels.map((item) => ({ value: item, label: LEVEL_NAMES[item] }))}
        />
        <Select
          label="Період"
          value={year}
          onChange={change('year')}
          options={[
            { value: '', label: 'Увесь доступний період' },
            ...profession.years.map((item) => ({ value: String(item), label: `${item} рік` })),
          ]}
        />
        <Button
          variant="quiet"
          disabled={params.size === 0}
          onClick={reset}
          className="justify-self-start sm:self-end"
        >
          <Icon name="reset" className="size-4" /> Скинути
        </Button>
      </Panel>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <Stat icon="files" label="Вакансій у вибірці" note="Успішно опрацьовано">
          <span className="text-2xl leading-none text-primary tabular-nums sm:text-3xl">
            {data ? formatNumber(data.sampleSize) : '—'}
          </span>
        </Stat>
        <Stat icon="database" label="Джерело" note="Історичний набір">
          {hasSample ? data.sources.map((item) => SOURCE_NAMES[item] ?? item).join(', ') : '—'}
        </Stat>
        <Stat
          icon="calendar"
          label="Період вибірки"
          note="За місяцем публікації"
          className="col-span-2 lg:col-span-1"
        >
          {data?.period ? formatPeriod(data.period) : '—'}
        </Stat>
      </div>

      <Panel
        aria-labelledby="skills-title"
        aria-busy={state.status === 'loading'}
        className="mt-4 overflow-hidden"
      >
        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <h2 id="skills-title" className="text-xl font-bold tracking-tight sm:text-[23px]">
            Затребувані навички
          </h2>
          <p className="mt-1 text-sm text-muted">
            {profession.name} · {LEVEL_NAMES[level]}
            {hasSample &&
              ` · ${formatCount(data.skills.length, ['навичка', 'навички', 'навичок'])}`}
          </p>
          <p role="status" className="sr-only">
            {data && `У вибірці ${formatVacancies(data.sampleSize)}`}
          </p>
        </div>

        {state.status === 'error' && <LoadError retry={state.retry} />}
        {state.status === 'loading' && <SkillsTable />}
        {data && !hasSample && (
          <StateBox
            heading="h2"
            icon="inbox"
            title="Немає вакансій за вибраними параметрами"
            message="Змініть рівень або період, щоб переглянути іншу вибірку."
            action={
              <Button variant="secondary" onClick={reset}>
                Скинути фільтри
              </Button>
            }
          />
        )}
        {hasSample && (
          <>
            {data.sampleSize < data.minSampleSize && (
              <div className="px-4 pb-4 sm:px-6">
                <WarningNotice>
                  <strong className="block font-semibold">Недостатня вибірка</strong>
                  Проаналізовано менше {data.minSampleSize} вакансій, тому частоти можуть бути
                  нестабільними. Оберіть довший період або інший рівень.
                </WarningNotice>
              </div>
            )}
            <SkillsTable skills={data.skills} />
            <p className="flex items-start gap-2 border-t border-line px-4 py-3 text-xs text-muted sm:px-6">
              <Icon name="info" className="mt-px size-4" />
              Відсоток показує частку вакансій, у яких згадано навичку. Одна вакансія може містити
              кілька навичок. Дані історичні й не описують поточний ринок.
            </p>
          </>
        )}
      </Panel>
    </>
  );
}

interface StatProps {
  icon: IconName;
  label: string;
  note: string;
  className?: string;
  children: ReactNode;
}

function Stat({ icon, label, note, className = '', children }: StatProps) {
  return (
    <div
      className={`flex min-w-0 items-start gap-3 rounded-panel border border-line bg-surface p-3.5 sm:p-4 ${className}`}
    >
      <span className="hidden size-9 shrink-0 place-items-center rounded-lg bg-tint text-primary sm:grid">
        <Icon name={icon} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="mt-1 text-lg leading-snug font-bold tracking-tight break-words">{children}</p>
        <p className="mt-1 text-xs text-muted">{note}</p>
      </div>
    </div>
  );
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <StateBox
      role="alert"
      heading="h2"
      icon="alert"
      title="Не вдалося завантажити аналітику"
      message="Перевірте підключення та повторіть спробу."
      action={
        <Button variant="secondary" onClick={retry}>
          Спробувати ще раз
        </Button>
      }
    />
  );
}

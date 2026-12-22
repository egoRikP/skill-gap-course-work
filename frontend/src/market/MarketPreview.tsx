import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { Tabs } from '../components/Tabs';
import { formatPeriod, formatShare, formatSources, formatVacancies } from '../format';
import { useApi } from '../useApi';
import { ShareBar, SkeletonBar } from './ShareBar';
import { analyticsPath, type MarketAnalytics, type ProfessionOption } from './types';

const LEVEL = 'JUNIOR';
/**
 * Напрями прикладу. anchor — навичка, для якої показуємо супутні: сполучення HTML із CSS очевидне,
 * а Node.js є в кожній вакансії свого напряму.
 */
const PREVIEWS = [
  { key: 'frontend', label: 'Frontend', anchor: 'react' },
  { key: 'backend-nodejs', label: 'Backend', anchor: 'sql' },
] as const;
type PreviewKey = (typeof PREVIEWS)[number]['key'];
const PREVIEW_SIZE = 5;
const COMPANIONS_SIZE = 3;

/** Реальні частоти на головній; якщо даних немає, блок не показуємо. */
export function MarketPreview() {
  const [selected, setSelected] = useState<PreviewKey>('frontend');
  const professions = useApi<{ professions: ProfessionOption[] }>('/market/professions');
  const state = useApi<MarketAnalytics>(analyticsPath({ profession: selected, level: LEVEL }));

  // Перемикач має сенс, лише якщо є вакансії кожного з напрямів.
  const available = professions.status === 'success' ? professions.data.professions : [];
  const hasTabs = PREVIEWS.every(({ key }) =>
    available.some((item) => item.key === key && item.levels.includes(LEVEL)),
  );
  const { label, anchor } = PREVIEWS.find(({ key }) => key === selected)!;

  if (!hasTabs && state.status === 'error') return null;
  if (!hasTabs && state.status === 'success' && state.data.skills.length === 0) return null;

  return (
    <Panel aria-labelledby="preview-title" className="p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="preview-title" className="text-lg font-bold tracking-tight">
          Затребувані навички
        </h2>
        <p className="text-sm text-muted">{hasTabs ? 'Junior' : `${label} · Junior`}</p>
      </div>
      {hasTabs && (
        <Tabs
          id="preview"
          label="Напрям"
          tabs={PREVIEWS}
          value={selected}
          onChange={setSelected}
          variant="pill"
        />
      )}
      <div
        {...(hasTabs && {
          role: 'tabpanel',
          id: 'preview-panel',
          'aria-labelledby': `preview-${selected}`,
        })}
        aria-busy={state.status === 'loading'}
        className="mt-3 border-t border-line pt-4"
      >
        {state.status === 'error' ? (
          <div role="alert" className="grid justify-items-start gap-3 text-sm">
            <p>Не вдалося завантажити навички.</p>
            <Button variant="secondary" onClick={state.retry}>
              Спробувати ще раз
            </Button>
          </div>
        ) : (
          <Preview
            data={state.status === 'success' ? state.data : undefined}
            profession={selected}
            anchor={anchor}
          />
        )}
      </div>
    </Panel>
  );
}

interface PreviewProps {
  /** Немає, доки дані завантажуються. */
  data?: MarketAnalytics;
  profession: PreviewKey;
  anchor: string;
}

function Preview({ data, profession, anchor }: PreviewProps) {
  const combination = data && anchorCombination(data, anchor);
  return (
    <>
      <ul className="grid gap-3 text-sm">
        {data
          ? data.skills.slice(0, PREVIEW_SIZE).map(({ key, name, share }) => (
              <li key={key} className="grid grid-cols-[88px_1fr] items-center gap-3">
                <span className="font-medium">{name}</span>
                <ShareBar share={share} />
              </li>
            ))
          : Array.from({ length: PREVIEW_SIZE }, (_, index) => (
              <li key={index} className="py-1">
                <SkeletonBar />
              </li>
            ))}
      </ul>
      {!data && (
        <div className="mt-4 grid h-33 content-center gap-4 border-t border-line pt-4">
          <SkeletonBar className="w-1/2" />
          <SkeletonBar />
          <SkeletonBar />
        </div>
      )}
      {combination && (
        <section
          aria-labelledby="companions-title"
          className="mt-4 border-t border-line pt-4 text-sm"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="companions-title">
              У вакансіях із <strong className="font-semibold">{combination.name}</strong> також
              згадують
            </h3>
            <Link
              to={`/analytics?${new URLSearchParams({ profession, level: LEVEL, view: 'combinations', skills: anchor })}`}
              aria-label={`Детальніше про комбінації з ${combination.name}`}
              className="shrink-0 font-semibold text-primary hover:underline"
            >
              Детальніше
            </Link>
          </div>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {combination.companions.map(({ key, name, confidence }) => (
              <li
                key={key}
                className="rounded-control bg-tint px-1 py-2 text-center sm:px-3 sm:text-left"
              >
                <span className="block text-lg font-bold tracking-tight tabular-nums">
                  {formatShare(confidence)}
                </span>
                <span className="block text-xs break-words sm:text-sm">{name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-4 min-h-12 border-t border-line pt-3 text-xs text-muted">
        {data && (
          <>
            Частка вакансій, у яких згадано навичку. Історична вибірка{' '}
            {[
              formatSources(data.sources),
              formatVacancies(data.sampleSize),
              data.period && formatPeriod(data.period),
            ]
              .filter(Boolean)
              .join(', ')}
            .
            {data.sampleSize < data.minSampleSize &&
              ' Вибірка мала, частоти можуть бути нестабільними.'}
          </>
        )}
      </p>
    </>
  );
}

/**
 * Найчастіші супутники навички. Пари вже впорядковані за частотою, а основа в них спільна, тож
 * порядок ймовірностей такий самий. За малої кількості вакансій ймовірність нестабільна, а навичка,
 * яка є в усіх вакансіях, нічого не додає.
 */
function anchorCombination({ skills, pairs, minSampleSize }: MarketAnalytics, anchorKey: string) {
  const anchor = skills.find(({ key }) => key === anchorKey);
  if (!anchor || anchor.vacancyCount < minSampleSize) return null;
  const common = new Set(skills.filter(({ share }) => share === 1).map(({ key }) => key));
  const companions = pairs
    .filter(({ skills: pair }) => pair.some(({ key }) => key === anchorKey))
    .map(({ skills: pair, vacancyCount }) => ({
      ...pair.find(({ key }) => key !== anchorKey)!,
      confidence: vacancyCount / anchor.vacancyCount,
    }))
    .filter(({ key }) => !common.has(key))
    .slice(0, COMPANIONS_SIZE);
  return companions.length > 0 ? { name: anchor.name, companions } : null;
}

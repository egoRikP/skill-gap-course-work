import { Link } from 'react-router';
import { Panel } from '../components/Panel';
import { formatPeriod, formatShare, formatSources, formatVacancies } from '../format';
import { useApi } from '../useApi';
import { ShareBar, SkeletonBar } from './ShareBar';
import { analyticsPath, type MarketAnalytics } from './types';

const PREVIEW = { profession: 'frontend', level: 'JUNIOR' } as const;
const PREVIEW_PATH = analyticsPath(PREVIEW);
const PREVIEW_SIZE = 5;
/** Приклад комбінації: основа HTML, CSS і JavaScript разом очевидна, а React — ні. */
const ANCHOR = 'react';
const COMPANIONS_SIZE = 3;

/** Реальні частоти на головній; якщо даних немає, блок не показуємо. */
export function MarketPreview() {
  const state = useApi<MarketAnalytics>(PREVIEW_PATH);
  if (state.status === 'error') return null;
  if (state.status === 'success' && state.data.skills.length === 0) return null;

  const data = state.status === 'success' ? state.data : undefined;
  const combination = data && anchorCombination(data);
  return (
    <Panel aria-labelledby="preview-title" aria-busy={!data} className="p-5 sm:p-6">
      <p className="text-sm text-muted">Затребувані навички</p>
      <h2 id="preview-title" className="mt-0.5 text-lg font-bold tracking-tight">
        Frontend · Junior
      </h2>
      <ul className="mt-4 grid gap-3 border-t border-line pt-4 text-sm">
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
              to={`/analytics?${new URLSearchParams({ ...PREVIEW, view: 'combinations', skills: ANCHOR })}`}
              aria-label={`Детальніше про комбінації з ${combination.name}`}
              className="shrink-0 font-semibold text-primary hover:underline"
            >
              Детальніше
            </Link>
          </div>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {combination.companions.map(({ key, name, confidence }) => (
              <li key={key} className="rounded-control bg-tint px-1 py-2 text-center sm:px-3 sm:text-left">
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
    </Panel>
  );
}

/**
 * Найчастіші супутники ANCHOR. Пари вже впорядковані за частотою, а основа в них спільна, тож
 * порядок ймовірностей такий самий. За малої кількості вакансій ймовірність нестабільна.
 */
function anchorCombination({ skills, pairs, minSampleSize }: MarketAnalytics) {
  const anchor = skills.find(({ key }) => key === ANCHOR);
  if (!anchor || anchor.vacancyCount < minSampleSize) return null;
  const companions = pairs
    .filter(({ skills: pair }) => pair.some(({ key }) => key === ANCHOR))
    .slice(0, COMPANIONS_SIZE)
    .map(({ skills: pair, vacancyCount }) => ({
      ...pair.find(({ key }) => key !== ANCHOR)!,
      confidence: vacancyCount / anchor.vacancyCount,
    }));
  return companions.length > 0 ? { name: anchor.name, companions } : null;
}

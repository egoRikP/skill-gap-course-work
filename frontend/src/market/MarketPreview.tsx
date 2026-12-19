import { Panel } from '../components/Panel';
import { formatPeriod, formatSources, formatVacancies } from '../format';
import { useApi } from '../useApi';
import { ShareBar, SkeletonBar } from './ShareBar';
import { analyticsPath, type MarketAnalytics } from './types';

const PREVIEW_PATH = analyticsPath({ profession: 'frontend', level: 'JUNIOR' });
const PREVIEW_SIZE = 5;

/** Реальні частоти на головній; якщо даних немає, блок не показуємо. */
export function MarketPreview() {
  const state = useApi<MarketAnalytics>(PREVIEW_PATH);
  if (state.status === 'error') return null;
  if (state.status === 'success' && state.data.skills.length === 0) return null;

  const data = state.status === 'success' ? state.data : undefined;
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

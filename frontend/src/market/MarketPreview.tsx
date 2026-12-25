import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { Panel } from '../components/Panel';
import { Tabs } from '../components/Tabs';
import { useApi } from '../useApi';
import { ShareBar, SkeletonBar } from './ShareBar';
import { analyticsPath, type MarketAnalytics, type ProfessionOption } from './types';

const LEVEL = 'JUNIOR';
const PREVIEWS = [
  { key: 'frontend', label: 'Frontend' },
  { key: 'backend-nodejs', label: 'Backend' },
] as const;
type PreviewKey = (typeof PREVIEWS)[number]['key'];
const PREVIEW_SIZE = 5;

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
  const { label } = PREVIEWS.find(({ key }) => key === selected)!;

  if (!hasTabs && state.status === 'error') return null;
  if (!hasTabs && state.status === 'success' && state.data.skills.length === 0) return null;

  return (
    <Panel aria-labelledby="preview-title" className="p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="preview-title" className="text-lg font-bold tracking-tight">
          Затребувані навички
        </h2>
        <p className="text-sm text-muted">{hasTabs ? 'Junior' : `${label} Junior`}</p>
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
          <SkillRanking skills={state.status === 'success' ? state.data.skills : undefined} />
        )}
      </div>
      <p className="mt-4 text-xs text-muted">
        Частка проаналізованих вакансій, у яких згадується навичка
      </p>
      <div className="mt-4 border-t border-line pt-3 text-sm">
        <Link
          to="/analytics"
          className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary hover:underline"
        >
          Переглянути всі напрями <Icon name="arrow" className="size-4" />
        </Link>
      </div>
    </Panel>
  );
}

function SkillRanking({ skills }: { skills?: MarketAnalytics['skills'] }) {
  return (
    <ul className="grid gap-3 text-sm">
      {skills
        ? skills.slice(0, PREVIEW_SIZE).map(({ key, name, share }) => (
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
  );
}

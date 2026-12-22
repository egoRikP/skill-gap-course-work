import { useRef, useState, type KeyboardEvent } from 'react';
import { Panel } from '../components/Panel';
import { ShowAllButton } from '../components/ShowAllButton';
import { formatCount, formatFrequency, formatVacancies } from '../format';
import { Bar, SkeletonBar } from './ShareBar';
import type { MarketAnalytics, SkillCombination, SkillName } from './types';

const VISIBLE_ROWS = 5;

const TABS = [
  { key: 'skills', label: 'Навички' },
  { key: 'pairs', label: 'Пари' },
  { key: 'triples', label: 'Трійки' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

interface MarketOverviewProps {
  sampleName: string;
  /** Немає, доки дані завантажуються. */
  data?: MarketAnalytics;
  onSelect: (skills: SkillName[]) => void;
}

/** Рейтинги навичок і комбінацій; натискання на рядок відкриває його в пошуку. */
export function MarketOverview({ sampleName, data, onSelect }: MarketOverviewProps) {
  const [tab, setTab] = useState<TabKey>('skills');
  const [isExpanded, setIsExpanded] = useState(false);
  const tabs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});

  const open = (key: TabKey) => {
    setTab(key);
    setIsExpanded(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = TABS.findIndex(({ key }) => key === tab) + step + TABS.length;
    const next = TABS[index % TABS.length]!.key;
    open(next);
    tabs.current[next]?.focus();
  };

  // Навичка — це комбінація з одного елемента, тож рядки однакові.
  const rows: SkillCombination[] | undefined =
    tab === 'skills' ? data?.skills.map((skill) => ({ ...skill, skills: [skill] })) : data?.[tab];
  const visible = isExpanded ? rows : rows?.slice(0, VISIBLE_ROWS);

  return (
    <Panel aria-labelledby="overview-title" aria-busy={!data} className="p-4 sm:p-5">
      <h2 id="overview-title" className="text-xl font-bold tracking-tight sm:text-2xl">
        Загальний огляд ринку
      </h2>
      <p className="mt-1 text-sm text-muted">
        {sampleName}
        {data && ` · ${formatCount(data.skills.length, ['технологія', 'технології', 'технологій'])}`}
      </p>
      <div
        role="tablist"
        aria-labelledby="overview-title"
        onKeyDown={onKeyDown}
        className="mt-3 flex gap-1"
      >
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            ref={(element) => {
              tabs.current[key] = element;
            }}
            type="button"
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls="overview-panel"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => open(key)}
            className="min-h-11 rounded-full px-4 text-sm font-semibold text-muted hover:text-primary aria-selected:bg-tint aria-selected:text-primary"
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="overview-panel" aria-labelledby={`tab-${tab}`} className="mt-3">
        <div aria-hidden="true" className="flex justify-between gap-3 text-sm text-muted">
          <span>{tab === 'skills' ? 'Технологія' : 'Комбінація технологій'}</span>
          <span>Частота згадування</span>
        </div>
        {rows?.length === 0 && (
          <p className="py-6 text-sm text-muted">
            У цій вибірці немає комбінацій, які повторюються.
          </p>
        )}
        <ul id="overview-rows" className="divide-y divide-line">
          {visible
            ? visible.map((row) => (
                <Row key={row.skills.map(({ key }) => key).join()} row={row} onSelect={onSelect} />
              ))
            : Array.from({ length: VISIBLE_ROWS }, (_, index) => (
                <li key={index} aria-hidden="true" className="grid h-[84px] content-center gap-4">
                  <SkeletonBar className="w-1/3" />
                  <SkeletonBar />
                </li>
              ))}
        </ul>
        {rows && rows.length > VISIBLE_ROWS && (
          <ShowAllButton
            isExpanded={isExpanded}
            setIsExpanded={setIsExpanded}
            controls="overview-rows"
          />
        )}
      </div>
    </Panel>
  );
}

function Row({
  row: { skills, share, vacancyCount },
  onSelect,
}: {
  row: SkillCombination;
  onSelect: (skills: SkillName[]) => void;
}) {
  return (
    <li className="group relative grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-3.5">
      <button
        type="button"
        aria-label={skills.map(({ name }) => name).join(' + ')}
        onClick={() => onSelect(skills.map(({ key, name }) => ({ key, name })))}
        className="flex min-w-0 flex-wrap gap-1.5 text-left text-sm font-semibold after:absolute after:inset-0"
      >
        {skills.map(({ key, name }) => (
          <span
            key={key}
            className="rounded-md bg-track px-2 py-1 transition-colors group-hover:bg-tint group-hover:text-primary"
          >
            {name}
          </span>
        ))}
      </button>
      <span className="text-right text-lg font-bold tracking-tight tabular-nums sm:text-xl">
        {formatFrequency(share)}
      </span>
      <Bar share={share} />
      <span className="min-w-24 text-right text-sm text-muted">{formatVacancies(vacancyCount)}</span>
    </li>
  );
}

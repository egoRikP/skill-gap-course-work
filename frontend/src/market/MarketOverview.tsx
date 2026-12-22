import { useState } from 'react';
import { Icon } from '../components/Icon';
import { ShowAllButton } from '../components/ShowAllButton';
import { Tabs } from '../components/Tabs';
import { formatCount, formatFrequency, formatVacancies } from '../format';
import { Bar, SkeletonBar } from './ShareBar';
import type { MarketAnalytics, SkillCombination, SkillName } from './types';

const VISIBLE_ITEMS = 8;

const RANKINGS = [
  { key: 'skills', label: 'Навички' },
  { key: 'pairs', label: 'Пари' },
  { key: 'triples', label: 'Трійки' },
] as const;
type RankingKey = (typeof RANKINGS)[number]['key'];

interface MarketOverviewProps {
  /** Немає, доки дані завантажуються. */
  data?: MarketAnalytics;
  onSelect: (skills: SkillName[]) => void;
}

/** Рейтинги навичок і комбінацій; натискання на картку відкриває її в аналізі комбінацій. */
export function MarketOverview({ data, onSelect }: MarketOverviewProps) {
  const [ranking, setRanking] = useState<RankingKey>('skills');
  const [isExpanded, setIsExpanded] = useState(false);

  // Навичка — це комбінація з одного елемента, тож картки однакові.
  const items: SkillCombination[] | undefined =
    ranking === 'skills'
      ? data?.skills.map((skill) => ({ ...skill, skills: [skill] }))
      : data?.[ranking];
  const visible = isExpanded ? items : items?.slice(0, VISIBLE_ITEMS);

  return (
    <section aria-labelledby="overview-title" aria-busy={!data}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="overview-title" className="text-xl font-bold tracking-tight sm:text-2xl">
          Найчастіше згадувані технології
        </h2>
        {data && (
          <p className="text-sm text-muted">
            {formatCount(data.skills.length, ['технологія', 'технології', 'технологій'])}
          </p>
        )}
      </div>
      <p className="mt-1 mb-3 text-sm text-muted">
        Частка вакансій, де їх згадано. Картка відкриває супутні технології.
      </p>
      <Tabs
        id="ranking"
        label="Рейтинг"
        tabs={RANKINGS}
        value={ranking}
        onChange={(key) => {
          setRanking(key);
          setIsExpanded(false);
        }}
        variant="pill"
      />
      <div
        role="tabpanel"
        id="ranking-panel"
        aria-labelledby={`ranking-${ranking}`}
        className="mt-3"
      >
        {items?.length === 0 && (
          <p className="py-6 text-sm text-muted">
            У цій вибірці немає комбінацій, які повторюються.
          </p>
        )}
        <ol id="ranking-items" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {visible
            ? visible.map((item, index) => (
                <Item
                  key={item.skills.map(({ key }) => key).join()}
                  item={item}
                  place={index + 1}
                  onSelect={onSelect}
                />
              ))
            : Array.from({ length: VISIBLE_ITEMS }, (_, index) => (
                <li
                  key={index}
                  aria-hidden="true"
                  className="grid h-32 content-center gap-4 rounded-control border border-line px-4"
                >
                  <SkeletonBar className="w-1/2" />
                  <SkeletonBar />
                </li>
              ))}
        </ol>
        {items && items.length > VISIBLE_ITEMS && (
          <ShowAllButton
            isExpanded={isExpanded}
            setIsExpanded={setIsExpanded}
            controls="ranking-items"
          />
        )}
      </div>
    </section>
  );
}

function Item({
  item: { skills, share, vacancyCount },
  place,
  onSelect,
}: {
  item: SkillCombination;
  place: number;
  onSelect: (skills: SkillName[]) => void;
}) {
  return (
    <li className="group relative flex flex-col rounded-control border border-line p-3 hover:border-gap hover:bg-tint sm:p-4">
      <div className="mb-1 flex gap-1.5 text-sm sm:text-base">
        <span aria-hidden="true" className="text-muted tabular-nums">
          {place}
        </span>
        <button
          type="button"
          onClick={() => onSelect(skills.map(({ key, name }) => ({ key, name })))}
          className="min-w-0 text-left font-semibold break-words group-hover:text-primary after:absolute after:inset-0 after:rounded-control focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-primary"
        >
          {skills.map(({ name }) => name).join(' + ')}
        </button>
      </div>
      {/* mt-auto вирівнює числа, якщо назва сусідньої комбінації довша. */}
      <span className="mt-auto text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
        {formatFrequency(share)}
      </span>
      <Bar share={share} className="my-2 h-2 flex-none" />
      <span className="flex items-center justify-between gap-1 text-sm text-muted">
        {formatVacancies(vacancyCount)}
        <Icon name="arrow" className="size-4 group-hover:text-primary" />
      </span>
    </li>
  );
}

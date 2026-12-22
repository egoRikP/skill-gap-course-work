import { useState } from 'react';
import { ShowAllButton } from '../components/ShowAllButton';
import { formatVacancies } from '../format';
import { ShareBar, SkeletonBar } from './ShareBar';
import type { SkillCombination, SkillName } from './types';

const VISIBLE_COMBINATIONS = 10;
const SIZES = { pairs: 'Пари', triples: 'Трійки' };
type Size = keyof typeof SIZES;

interface CombinationsListProps {
  /** Немає, доки дані завантажуються. */
  combinations?: Record<Size, SkillCombination[]>;
  onSelect: (skills: SkillName[]) => void;
}

/** Рейтинг комбінацій; натискання відкриває набір у пошуку. */
export function CombinationsList({ combinations, onSelect }: CombinationsListProps) {
  const [size, setSize] = useState<Size>('pairs');
  const [isExpanded, setIsExpanded] = useState(false);
  const items = combinations?.[size];
  const visible = isExpanded ? items : items?.slice(0, VISIBLE_COMBINATIONS);

  return (
    <>
      <div className="flex items-center border-y border-line bg-canvas px-4 py-1.5 sm:px-6">
        <div role="group" aria-label="Розмір комбінації" className="-ml-3 flex gap-1">
          {(Object.keys(SIZES) as Size[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={size === key}
              onClick={() => setSize(key)}
              className="min-h-11 rounded-control px-3 text-sm font-semibold text-muted hover:text-primary aria-pressed:text-primary aria-pressed:underline aria-pressed:decoration-2 aria-pressed:underline-offset-8"
            >
              {SIZES[key]}
            </button>
          ))}
        </div>
      </div>
      {items?.length === 0 && (
        <p className="px-4 py-6 text-sm text-muted sm:px-6">
          У цій вибірці немає комбінацій, які повторюються.
        </p>
      )}
      <ul id="combinations" className="divide-y divide-line">
        {visible
          ? visible.map(({ skills, share, vacancyCount }) => (
              <li
                key={skills.map(({ key }) => key).join()}
                className="relative px-4 py-3 text-sm hover:bg-tint sm:px-6"
              >
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelect(skills)}
                    className="min-w-0 text-left font-semibold break-words after:absolute after:inset-0"
                  >
                    {skills.map(({ name }) => name).join(' + ')}
                  </button>
                  <span className="text-xs whitespace-nowrap text-muted-strong">
                    {formatVacancies(vacancyCount)}
                  </span>
                </div>
                <ShareBar share={share} />
              </li>
            ))
          : Array.from({ length: 6 }, (_, index) => (
              <li key={index} aria-hidden="true" className="grid gap-3 px-4 py-4 sm:px-6">
                <SkeletonBar className="w-1/2" />
                <SkeletonBar />
              </li>
            ))}
      </ul>
      {items && items.length > VISIBLE_COMBINATIONS && (
        <div className="border-t border-line p-2 text-center">
          <ShowAllButton
            isExpanded={isExpanded}
            setIsExpanded={setIsExpanded}
            label={`Показати перші ${items.length}`}
            controls="combinations"
          />
        </div>
      )}
    </>
  );
}

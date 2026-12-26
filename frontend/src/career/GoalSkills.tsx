import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { formatFrequency, formatPeriod, formatSources, formatVacancies } from '../format';
import { Bar } from '../market/ShareBar';
import type { ProfileSample, SkillGap } from './types';

/** Скільки технологій видно до розгортання. */
const VISIBLE_COUNT = 3;

/** Технології цілі та їхня зафіксована частота; на телефоні перелік спершу згорнуто. */
export function GoalSkills({ skillGap }: { skillGap: SkillGap }) {
  const { profession, level, skills, sample } = skillGap;
  const [isExpanded, setIsExpanded] = useState(false);
  const id = useId();
  const analyticsLink = (skill: string) =>
    `/analytics?${new URLSearchParams({
      profession: profession.key,
      level,
      view: 'combinations',
      skills: skill,
    })}`;

  return (
    <section aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <div className="min-w-0">
          <h3 id={`${id}-title`} className="font-semibold">
            Попит на технології
          </h3>
          <SampleNote sample={sample} isExpanded={isExpanded} />
        </div>
        <Button
          variant="quiet"
          aria-expanded={isExpanded}
          aria-controls={id}
          onClick={() => setIsExpanded(!isExpanded)}
          className="-mx-4 text-primary print:hidden"
        >
          {isExpanded ? 'Згорнути' : `Детальніше: усі ${skills.length}`}
          <Icon name="down" className={`size-4 ${isExpanded ? 'rotate-180' : ''}`} />
        </Button>
      </div>
      <ul
        id={id}
        className={`mt-3 gap-x-7 gap-y-4 sm:grid-cols-3 ${isExpanded ? 'grid' : 'hidden sm:grid print:grid'}`}
      >
        {skills.map(({ key, name, marketShare }, index) => (
          <li
            key={key}
            className={`group relative content-start gap-1.5 break-inside-avoid ${
              isExpanded || index < VISIBLE_COUNT ? 'grid' : 'hidden print:grid'
            }`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <Link
                to={analyticsLink(key)}
                aria-label={`${name}: аналітика вакансій`}
                className="min-w-0 font-semibold break-words after:absolute after:-inset-1.5 after:rounded-control group-hover:text-primary focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-primary"
              >
                {name}
              </Link>
              <span className="text-sm font-semibold tabular-nums">
                {marketShare === null ? '—' : formatFrequency(marketShare)}
                <span className="sr-only">
                  {marketShare === null ? ' частота невідома' : ' вакансій'}
                </span>
              </span>
            </div>
            <div className="flex">
              <Bar share={marketShare ?? 0} className="h-1.5" />
            </div>
          </li>
        ))}
      </ul>
      {isExpanded && sample.size > 0 && (
        <p className="mt-3 text-xs text-muted">
          Частоти зафіксовано під час публікації профілю, в аналітиці вони можуть бути новішими.
        </p>
      )}
    </section>
  );
}

/** Обсяг, джерела й період вибірки, за якою зафіксовано частоти; про замалу — попередження. */
function SampleNote({ sample, isExpanded }: { sample: ProfileSample; isExpanded: boolean }) {
  const { size, minSize, sources, period } = sample;
  if (size === 0) {
    return (
      <p className="text-sm text-muted">
        Під час публікації профілю вакансій не було, тож частоти невідомі.
      </p>
    );
  }
  return (
    <div className="text-sm text-muted">
      {/* На телефоні в згорнутому вигляді часток не видно. */}
      <p className={isExpanded ? '' : 'hidden sm:block print:block'}>
        Частка вакансій, у яких згадано технологію.
      </p>
      <p>
        {[formatVacancies(size), formatSources(sources), period && formatPeriod(period)]
          .filter(Boolean)
          .join(', ')}
        {size < minSize && `. Вакансій менше ${minSize}, тому частоти нестабільні.`}
      </p>
    </div>
  );
}

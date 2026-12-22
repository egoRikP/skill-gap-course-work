import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { formatFrequency, formatPeriod, formatSources, formatVacancies } from '../format';
import { Bar } from '../market/ShareBar';
import type { ProfileSample, SkillGap, SkillGapTopic } from './types';

/** Технології цілі: зафіксована частота у вакансіях і стан їхніх тем. */
export function GoalSkills({ skillGap }: { skillGap: SkillGap }) {
  const { profession, level, skills, topics, sample } = skillGap;
  const analyticsLink = (skill: string) =>
    `/analytics?${new URLSearchParams({
      profession: profession.key,
      level,
      view: 'combinations',
      skills: skill,
    })}`;

  return (
    <div className="px-5 pb-5 sm:px-6">
      <p className="text-sm text-muted">Частка вакансій, де згадано технологію.</p>
      <ul className="mt-1 divide-y divide-line">
        {skills.map(({ key, name, marketShare }) => (
          <li
            key={key}
            className="group relative grid min-h-11 break-inside-avoid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-1.5"
          >
            <div className="min-w-0 sm:grid sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-baseline sm:gap-x-3">
              <Link
                to={analyticsLink(key)}
                aria-label={`${name}: аналітика вакансій`}
                className="font-semibold break-words after:absolute after:inset-0 after:rounded-control group-hover:text-primary focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-primary"
              >
                {name}
              </Link>
              <TopicStates topics={topics.filter(({ skillKey }) => skillKey === key)} />
            </div>
            <div className="flex items-center gap-2.5">
              {marketShare !== null && (
                <span className="hidden w-32 sm:flex lg:w-64">
                  <Bar share={marketShare} className="h-2" />
                </span>
              )}
              <span className="w-14 text-right text-sm font-semibold tabular-nums">
                {marketShare === null ? '—' : formatFrequency(marketShare)}
                <span className="sr-only">
                  {marketShare === null ? ' частота невідома' : ' вакансій'}
                </span>
              </span>
            </div>
            <Icon
              name="arrow"
              className="size-4 text-muted group-hover:text-primary print:hidden"
            />
          </li>
        ))}
      </ul>
      <SampleNote sample={sample} />
    </div>
  );
}

/** Стани не змішуємо: неоцінена тема — не прогалина. */
function TopicStates({ topics }: { topics: SkillGapTopic[] }) {
  const unknown = topics.filter(({ gap }) => gap === null).length;
  const satisfied = topics.filter(({ gap }) => gap === 0).length;
  const states = [
    { label: 'виконано', count: satisfied, color: 'text-success' },
    { label: 'прогалини', count: topics.length - unknown - satisfied, color: 'text-warning' },
    { label: 'не оцінено', count: unknown, color: 'text-muted' },
  ].filter(({ count }) => count > 0);
  return (
    <p className="text-sm text-muted">
      Теми:{' '}
      {states.map(({ label, count, color }, index) => (
        <span key={label}>
          {index > 0 && ' · '}
          <span className={`whitespace-nowrap ${color}`}>
            {label} {count}
          </span>
        </span>
      ))}
    </p>
  );
}

function SampleNote({ sample }: { sample: ProfileSample }) {
  const { size, minSize, sources, period } = sample;
  return (
    <p className="mt-2 text-xs text-muted">
      {size === 0 ? (
        'Під час публікації профілю вакансій не було, тож частоти невідомі.'
      ) : (
        <>
          Вибірка профілю:{' '}
          {[formatVacancies(size), formatSources(sources), period && formatPeriod(period)]
            .filter(Boolean)
            .join(' · ')}
          . Частоти зафіксовано під час публікації профілю, в аналітиці вони можуть бути новішими.
          {size < minSize && ` Вакансій менше ${minSize}, тому частоти нестабільні.`}
        </>
      )}
    </p>
  );
}

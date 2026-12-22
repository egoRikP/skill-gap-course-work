import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { PrintedPriority } from './PriorityDetails';
import { prerequisiteNote, stepAction, stepGain, stepState } from './step';
import type { RoadmapStep } from './types';
import type { TopicCheck } from './useTopicCheck';

interface TopicRowProps {
  step: RoadmapStep;
  /** Місце в рекомендованому порядку; для відкладених тем його не показуємо. */
  number?: number;
  isCurrent?: boolean;
  /** Скільки відповідності цілі дасть тема, 0–1. */
  potential: number | undefined;
  check: TopicCheck;
}

// Посилання чи кнопка накриває весь рядок, тож фокус показуємо навколо нього.
const ACTION =
  'inline-flex items-center gap-2 text-left text-sm font-semibold text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-primary disabled:opacity-60';

/** Рядок дорожньої карти: тема, що про неї відомо, та одна дія. Натиснути можна будь-де. */
export function TopicRow({ step, number, isCurrent = false, potential, check }: TopicRowProps) {
  const { topic, type } = step;
  const isLocked = type === 'DIAGNOSTIC' && check.isLocked;
  const label = stepAction(step);
  const notice = check.noticeFor(topic.key);
  const arrow = (
    <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
  );
  const facts = [stepState(step), stepGain(step, potential), prerequisiteNote(step)];
  return (
    <li
      aria-current={isCurrent ? 'step' : undefined}
      className={`group relative grid break-inside-avoid gap-x-3 gap-y-1.5 px-5 py-3 sm:items-center sm:gap-x-4 sm:px-6 ${
        number === undefined
          ? 'sm:grid-cols-[minmax(0,1fr)_auto]'
          : 'grid-cols-[1.75rem_minmax(0,1fr)] sm:grid-cols-[1.75rem_minmax(0,1fr)_auto]'
      } ${isCurrent ? 'bg-tint' : isLocked ? '' : 'hover:bg-canvas'}`}
    >
      {number !== undefined && (
        <span
          className={`grid size-7 place-items-center rounded-full text-sm font-semibold tabular-nums ${
            isCurrent ? 'bg-primary text-white' : 'bg-track text-muted-strong'
          }`}
        >
          {number}
        </span>
      )}
      <div className="min-w-0">
        <p className="font-semibold break-words">
          {topic.name}
          <span className="font-normal text-muted">
            {' '}
            · {topic.skill}
            {isCurrent && ' · зараз'}
          </span>
        </p>
        <p className="text-sm break-words text-muted">{facts.filter(Boolean).join(' · ')}</p>
        <PrintedPriority priority={step.priority} />
      </div>
      <div
        className={`print:hidden ${number === undefined ? '' : 'col-start-2 sm:col-start-auto'}`}
      >
        <RowAction
          isLocked={isLocked}
          href={type === 'LEARNING' ? `/goal/topics/${topic.key}` : null}
          label={label}
          name={topic.name}
          check={check}
          topicKey={topic.key}
          arrow={arrow}
        />
      </div>
      {notice && <div className="relative z-1 col-span-full">{notice}</div>}
    </li>
  );
}

interface RowActionProps {
  isLocked: boolean;
  /** null — дія починає перевірку. */
  href: string | null;
  label: string;
  name: string;
  topicKey: string;
  check: TopicCheck;
  arrow: ReactNode;
}

function RowAction({ isLocked, href, label, name, topicKey, check, arrow }: RowActionProps) {
  if (isLocked) {
    return <p className="text-sm text-muted">Спершу завершіть розпочату перевірку</p>;
  }
  return href ? (
    <Link to={href} aria-label={`${label}: ${name}`} className={ACTION}>
      {label} {arrow}
    </Link>
  ) : (
    <button
      type="button"
      aria-label={`${label}: ${name}`}
      disabled={check.isPending}
      onClick={() => check.start(topicKey)}
      className={ACTION}
    >
      {label} {arrow}
    </button>
  );
}

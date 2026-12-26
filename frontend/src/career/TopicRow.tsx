import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { PrintedPriority } from './PriorityDetails';
import { prerequisiteNote, stepAction, stepState } from './step';
import type { RoadmapStep } from './types';
import type { TopicCheck } from './useTopicCheck';

interface TopicRowProps {
  step: RoadmapStep;
  check: TopicCheck;
}

// Посилання чи кнопка накриває всю картку, тож фокус показуємо навколо нього.
const ACTION =
  'inline-flex items-center gap-2 text-left text-sm font-semibold text-primary after:absolute after:inset-0 after:rounded-panel focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-primary disabled:opacity-60';

/** Картка дорожньої карти: тема, що про неї відомо, та одна дія. Натиснути можна будь-де. */
export function TopicRow({ step, check }: TopicRowProps) {
  const { topic, type } = step;
  const isLocked = type === 'DIAGNOSTIC' && check.isLocked;
  const prerequisites = prerequisiteNote(step);
  const notice = check.noticeFor(topic.key);
  return (
    <div
      className={`group relative grid break-inside-avoid gap-x-6 gap-y-1 rounded-panel border border-line px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5 ${
        isLocked ? '' : 'hover:border-primary'
      }`}
    >
      <div className="min-w-0">
        <p className="font-semibold break-words">{topic.name}</p>
        <p className="text-sm text-muted">{stepState(step)}</p>
        {prerequisites && <p className="text-sm break-words text-muted">{prerequisites}</p>}
        <PrintedPriority priority={step.priority} />
      </div>
      <div className="print:hidden">
        <RowAction
          isLocked={isLocked}
          href={type === 'LEARNING' ? `/goal/topics/${topic.key}` : null}
          label={stepAction(step)}
          name={topic.name}
          check={check}
          topicKey={topic.key}
          arrow={
            <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
          }
        />
      </div>
      {notice && <div className="relative z-1 col-span-full mt-2">{notice}</div>}
    </div>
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

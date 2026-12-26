import { Link } from 'react-router';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { PrintedPriority } from './PriorityDetails';
import { prerequisiteNote, stepAction, stepState } from './step';
import type { RoadmapStep } from './types';
import type { TopicCheck } from './useTopicCheck';

/** Посилання накриває всю картку, тож фокус показуємо навколо неї. */
export const CARD_LINK =
  'after:absolute after:inset-0 after:rounded-panel focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-primary';

interface TopicRowProps {
  step: RoadmapStep;
  check: TopicCheck;
}

/**
 * Картка дорожньої карти: веде на сторінку теми, а праворуч дія, потрібна саме зараз.
 * Навчання починається на тій самій сторінці, тому окремого посилання для нього немає.
 */
export function TopicRow({ step, check }: TopicRowProps) {
  const { topic, type } = step;
  const prerequisites = prerequisiteNote(step);
  const notice = check.noticeFor(topic.key);
  return (
    <div className="group relative grid break-inside-avoid gap-x-6 gap-y-1 rounded-panel border border-line px-4 py-2.5 hover:border-primary sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
      <div className="min-w-0">
        <p className="font-semibold break-words group-hover:text-primary">
          <Link to={`/goal/topics/${topic.key}`} className={CARD_LINK}>
            {topic.name}
          </Link>
        </p>
        <p className="text-sm text-muted">{stepState(step)}</p>
        {prerequisites && <p className="text-sm break-words text-muted">{prerequisites}</p>}
        <PrintedPriority priority={step.priority} />
      </div>
      <div className="-mx-4 print:hidden">
        <RowAction step={step} isLearning={type === 'LEARNING'} check={check} />
      </div>
      {notice && <div className="relative z-1 col-span-full mt-2">{notice}</div>}
    </div>
  );
}

function RowAction({
  step,
  isLearning,
  check,
}: TopicRowProps & { isLearning: boolean }) {
  const label = stepAction(step);
  const arrow = <Icon name="arrow" className="size-4" />;
  if (isLearning) {
    return (
      <p
        aria-hidden="true"
        className="inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-primary"
      >
        {label} {arrow}
      </p>
    );
  }
  if (check.isLocked) {
    return <p className="px-4 text-sm text-muted">Спершу завершіть розпочату перевірку</p>;
  }
  return (
    <Button
      variant="quiet"
      aria-label={`${label}: ${step.topic.name}`}
      disabled={check.isPending}
      onClick={() => check.start(step.topic.key)}
      className="relative z-1 text-primary"
    >
      {label} {arrow}
    </Button>
  );
}

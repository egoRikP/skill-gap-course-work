import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { LevelScale } from '../components/LevelScale';
import { Panel } from '../components/Panel';
import { formatDate } from '../format';
import { CARD_LINK } from './TopicRow';
import type { RoadmapStep, SkillGapTopic } from './types';
import type { TopicCheck } from './useTopicCheck';

interface CompletedListProps {
  topics: SkillGapTopic[];
  /** Кроки карти: матеріали відкрито лише для них. */
  steps: RoadmapStep[];
  check: TopicCheck;
}

/** Окрема панель, лише коли карти немає; інакше ці теми — вкладка карти. */
export function CompletedTopics({
  topics,
  steps,
  isInitiallyOpen,
  check,
}: CompletedListProps & { isInitiallyOpen: boolean }) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  if (topics.length === 0) return null;
  return (
    <Panel className="overflow-hidden">
      <h2>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls="completed-topics"
          onClick={() => setIsOpen(!isOpen)}
          className="flex min-h-12 w-full items-center justify-between gap-3 bg-success-tint px-5 py-2.5 text-left font-semibold text-success -outline-offset-3 sm:px-6"
        >
          <span className="inline-flex items-center gap-2">
            <Icon name="check" className="size-4" />
            Завершені теми ({topics.length})
          </span>
          <Icon name="down" className={`size-5 print:hidden ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div id="completed-topics" className={isOpen ? '' : 'hidden print:block'}>
        <CompletedList topics={topics} steps={steps} check={check} />
      </div>
    </Panel>
  );
}

export function CompletedList({ topics, steps, check }: CompletedListProps) {
  const stepOf = new Map(steps.map((step) => [step.topic.key, step]));
  return (
    <ul className="divide-y divide-line">
      {topics.map(({ key, name, skill, confirmedLevel, requiredLevel }) => (
        <li
          key={key}
          className="group relative grid break-inside-avoid gap-x-6 gap-y-2 px-5 py-3 sm:px-6 md:grid-cols-[1fr_220px_auto] md:items-center"
        >
          <div className="min-w-0">
            <p className="font-semibold break-words">
              {stepOf.has(key) ? (
                <Link
                  to={`/goal/topics/${key}`}
                  className={`group-hover:text-primary ${CARD_LINK}`}
                >
                  {name}
                </Link>
              ) : (
                name
              )}
            </p>
            <p className="text-sm text-muted">
              {skill}
              {stepOf.get(key)?.completedAt &&
                `, завершено ${formatDate(new Date(stepOf.get(key)!.completedAt!))}`}
            </p>
          </div>
          <LevelScale current={confirmedLevel} required={requiredLevel} />
          {stepOf.has(key) ? (
            <Icon
              name="arrow"
              className="hidden size-4 text-muted group-hover:text-primary md:block print:hidden"
            />
          ) : (
            // Сторінка теми відкрита лише для кроків карти, тож перевірити знову можна тільки тут.
            !check.isLocked && (
              <Button
                variant="quiet"
                aria-label={`Перевірити знання знову: ${name}`}
                disabled={check.isPending}
                onClick={() => check.start(key)}
                className="-mx-4 justify-self-start print:hidden"
              >
                Перевірити знання знову
              </Button>
            )
          )}
          {check.noticeFor(key)}
        </li>
      ))}
    </ul>
  );
}

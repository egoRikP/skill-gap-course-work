import { useState } from 'react';
import { Button, ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';
import { LevelScale } from '../components/LevelScale';
import { Panel } from '../components/Panel';
import { formatDate } from '../format';
import type { StartCheck } from './TopicCard';
import type { RoadmapStep, SkillGapTopic } from './types';

interface CompletedTopicsProps {
  topics: SkillGapTopic[];
  /** Кроки карти: матеріали відкрито лише для них. */
  steps: RoadmapStep[];
  isInitiallyOpen: boolean;
  check: StartCheck;
}

/** Згорнуті, щоб не відтісняти наступні кроки; у друкованому звіті видно завжди. */
export function CompletedTopics({
  topics,
  steps,
  isInitiallyOpen,
  check,
}: CompletedTopicsProps) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  if (topics.length === 0) return null;
  const stepOf = new Map(steps.map((step) => [step.topic.key, step]));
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
      <ul
        id="completed-topics"
        className={`divide-y divide-line ${isOpen ? '' : 'hidden print:block'}`}
      >
        {topics.map(({ key, name, skill, confirmedLevel, requiredLevel }) => (
          <li
            key={key}
            className="grid break-inside-avoid gap-x-6 gap-y-2 px-5 py-3 sm:px-6 md:grid-cols-[1fr_190px_auto] md:items-center"
          >
            <div className="min-w-0">
              <p className="font-semibold break-words">{name}</p>
              <p className="text-sm text-muted">
                {skill}
                {stepOf.get(key)?.completedAt &&
                  ` · завершено ${formatDate(new Date(stepOf.get(key)!.completedAt!))}`}
              </p>
            </div>
            <LevelScale current={confirmedLevel} required={requiredLevel} />
            <div className="-mx-4 flex flex-wrap md:justify-end print:hidden">
              {stepOf.has(key) && (
                <ButtonLink
                  to={`/goal/topics/${key}`}
                  variant="quiet"
                  aria-label={`Переглянути тему: ${name}`}
                >
                  Переглянути тему
                </ButtonLink>
              )}
              {!check.isLocked && (
                <Button
                  variant="quiet"
                  aria-label={`Перевірити знання знову: ${name}`}
                  disabled={check.isPending}
                  onClick={() => check.start(key)}
                >
                  Перевірити знання знову
                </Button>
              )}
            </div>
            {check.noticeFor(key)}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

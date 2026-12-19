import { useEffect, useRef } from 'react';
import type { InitialTopic } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { LevelScale } from '../components/LevelScale';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { formatCount } from '../format';
import type { Attempt } from './types';
import { useAttemptAction } from './useAttemptAction';

interface ResultPanelProps {
  attempt: Attempt;
  topic: InitialTopic | undefined;
  /** Наступна неоцінена тема. */
  next: InitialTopic | undefined;
  onStart: (attempt: Attempt) => void;
  onClose: () => void;
  onStale: () => void;
}

function describe(level: number | null, required: number | undefined): string {
  if (level === null) {
    return 'Для цієї теми забракло питань, тому рівень не визначено. Попередня оцінка, якщо вона була, не змінилася.';
  }
  if (level === 0) return 'Рівень 1 поки не підтверджено: з цієї теми варто почати з основ.';
  if (required === undefined) return 'Рівень знань теми підтверджено.';
  return level >= required
    ? 'Цього достатньо для вашої цілі.'
    : 'Для вашої цілі потрібен вищий рівень.';
}

export function ResultPanel({ attempt, topic, next, onStart, onClose, onStale }: ResultPanelProps) {
  const { run, isPending, error } = useAttemptAction(onStale);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <Panel aria-labelledby="result-title" className="grid max-w-3xl gap-4 p-5 sm:p-6">
      <div>
        <p className="text-sm text-muted">{attempt.topic.name}</p>
        <h2
          id="result-title"
          ref={heading}
          tabIndex={-1}
          className="mt-0.5 text-xl font-bold tracking-tight outline-none sm:text-[23px]"
        >
          {attempt.level === null ? 'Тему не оцінено' : `Підтверджений рівень: ${attempt.level}`}
        </h2>
      </div>
      {attempt.level !== null && (
        <LevelScale current={attempt.level} required={topic?.requiredLevel} />
      )}
      <p className="text-muted">
        {describe(attempt.level, topic?.requiredLevel)} Надано{' '}
        {formatCount(attempt.answeredCount, ['відповідь', 'відповіді', 'відповідей'])}.
        {attempt.level !== null && ' Якщо Roadmap уже сформовано, її оновлено за цим результатом.'}
      </p>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="flex flex-wrap gap-2.5">
        {next && (
          <Button disabled={isPending} onClick={() => void run('', { topic: next.key }, onStart)}>
            Далі: {next.name}
          </Button>
        )}
        {attempt.level !== null && (
          <ButtonLink to="/goal/roadmap" variant={next ? 'secondary' : 'primary'}>
            До Roadmap
          </ButtonLink>
        )}
        <Button
          variant={next || attempt.level !== null ? 'secondary' : 'primary'}
          disabled={isPending}
          onClick={onClose}
        >
          До переліку тем
        </Button>
      </div>
    </Panel>
  );
}

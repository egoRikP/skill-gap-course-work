import { useEffect, useRef } from 'react';
import type { InitialTopic } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { LevelScale } from '../components/LevelScale';
import { Panel } from '../components/Panel';
import { formatCount } from '../format';
import { AttemptError } from './AttemptError';
import type { Attempt } from './types';
import { useAttemptAction } from './useAttemptAction';

interface ResultPanelProps {
  attempt: Attempt;
  /** Наступна неоцінена тема. */
  next: InitialTopic | undefined;
  onStart: (attempt: Attempt) => void;
  onClose: () => void;
  onStale: () => void;
}

function titleOf(level: number | null): string {
  if (level === null) return 'Тему не оцінено';
  return level === 0 ? 'Рівень 1 поки не підтверджено' : `Підтверджений рівень знань: ${level}`;
}

function describe(level: number | null, required: number | null): string {
  if (level === null) {
    return 'Для цієї теми забракло питань, тому рівень не визначено. Попередня оцінка, якщо вона була, не змінилася.';
  }
  if (level === 0) return 'Варто почати цю тему з основ.';
  if (required === null) return 'Рівень знань теми підтверджено.';
  return level >= required
    ? 'Вимогу вашої цілі виконано.'
    : 'Для вашої цілі потрібен вищий рівень.';
}

function compare(previous: number, level: number): string {
  return previous === level ? `Рівень не змінився: ${level}` : `Було ${previous} → стало ${level}`;
}

export function ResultPanel({ attempt, next, onStart, onClose, onStale }: ResultPanelProps) {
  const action = useAttemptAction(onStale);
  const { run, isPending } = action;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <Panel aria-labelledby="result-title" className="grid gap-4 p-5 sm:p-6">
      <div>
        <p className="text-sm text-muted">{attempt.topic.name}</p>
        <h2
          id="result-title"
          ref={heading}
          tabIndex={-1}
          className="mt-0.5 text-xl font-bold tracking-tight outline-none sm:text-[23px]"
        >
          {titleOf(attempt.level)}
        </h2>
        {attempt.level !== null && attempt.previousLevel !== null && (
          <p className="mt-1 font-semibold">{compare(attempt.previousLevel, attempt.level)}</p>
        )}
      </div>
      {attempt.level !== null && (
        <LevelScale current={attempt.level} required={attempt.requiredLevel ?? undefined} />
      )}
      <p className="text-muted">
        {describe(attempt.level, attempt.requiredLevel)} Надано{' '}
        {formatCount(attempt.answeredCount, ['відповідь', 'відповіді', 'відповідей'])}.
        {attempt.level !== null && ' Roadmap враховує цей результат автоматично.'}
      </p>
      <AttemptError action={action} />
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

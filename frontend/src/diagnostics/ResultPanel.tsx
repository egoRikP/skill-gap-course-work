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
  /** Сторінка, з якої почали діагностику. */
  from: string;
  hasPlan: boolean;
  /** Чи оцінено хоча б одну початкову тему: цього досить для плану. */
  canGenerate: boolean;
  /** Наступна неоцінена початкова тема, поки плану немає. */
  next: InitialTopic | undefined;
  onStart: (attempt: Attempt) => void;
  onStale: () => void;
}

function titleOf(level: number | null): string {
  if (level === null) return 'Тему не оцінено';
  return level === 0 ? 'Рівень 1 поки не підтверджено' : `Ваш рівень: ${level}`;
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

/** Як результат вплинув на план. */
function describePlan({ attempt, hasPlan, canGenerate }: ResultPanelProps): string {
  if (attempt.level === null) return '';
  if (hasPlan) return attempt.requiredLevel === null ? '' : ' Дорожню карту вже оновлено.';
  return canGenerate
    ? ' Оцінених тем уже достатньо, щоб сформувати дорожню карту.'
    : ' Щоб сформувати дорожню карту, перевірте ще хоча б одну початкову тему.';
}

const DEVELOPMENT = { to: '/goal', label: 'До мого розвитку' };

/** Куди піти після результату: завжди до свого розвитку, а незавершене навчання можна продовжити. */
function linksFor({ attempt, from, hasPlan }: ResultPanelProps) {
  const { topic, level, requiredLevel } = attempt;
  const isSatisfied = level !== null && requiredLevel !== null && level >= requiredLevel;
  return hasPlan && from === `/goal/topics/${topic.key}` && !isSatisfied
    ? [{ to: from, label: 'Вивчити тему' }, DEVELOPMENT]
    : [DEVELOPMENT];
}

export function ResultPanel(props: ResultPanelProps) {
  const { attempt, next, onStart, onStale } = props;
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
        {describePlan(props)}
      </p>
      <AttemptError action={action} />
      <div className="flex flex-wrap gap-2.5">
        {next && (
          <Button disabled={isPending} onClick={() => void run('', { topic: next.key }, onStart)}>
            Далі: {next.name}
          </Button>
        )}
        {linksFor(props).map(({ to, label }, index) => (
          // Спроби вже немає, тому «Назад» не має вести на цей екран.
          <ButtonLink key={to} to={to} replace variant={next || index > 0 ? 'secondary' : 'primary'}>
            {label}
          </ButtonLink>
        ))}
      </div>
    </Panel>
  );
}

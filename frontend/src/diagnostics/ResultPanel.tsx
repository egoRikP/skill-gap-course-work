import { useEffect, useRef } from 'react';
import type { InitialTopic } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { LevelBar } from '../components/LevelScale';
import { Panel } from '../components/Panel';
import { formatCount } from '../format';
import { AttemptError } from './AttemptError';
import type { Attempt } from './types';
import { useAttemptAction } from './useAttemptAction';

interface ResultPanelProps {
  attempt: Attempt;
  hasPlan: boolean;
  /** Чи оцінено хоча б одну початкову тему: цього досить для плану. */
  canGenerate: boolean;
  /** Наступна неоцінена початкова тема, поки плану немає. */
  next: InitialTopic | undefined;
  onStart: (attempt: Attempt) => void;
  onStale: () => void;
}

function titleOf({ level, requiredLevel }: Attempt): string {
  if (level === null) return 'Тему не оцінено';
  if (level === 0) return 'Варто почати з основ';
  if (requiredLevel === null) return 'Рівень визначено';
  return level >= requiredLevel ? 'Вимогу цілі виконано' : 'Потрібно поглибити знання';
}

/** Вимога цілі, прогалина до неї та попередній рівень, якщо він змінився. */
function describe({ level, requiredLevel, previousLevel }: Attempt): string {
  if (level === null) {
    return 'Для цієї теми забракло питань, тому рівень не визначено. Попередня оцінка, якщо вона була, не змінилася.';
  }
  const parts = [];
  if (requiredLevel !== null) {
    parts.push(`Потрібен рівень ${requiredLevel}.`);
    if (level < requiredLevel) {
      parts.push(
        `Прогалина: ${formatCount(requiredLevel - level, ['рівень', 'рівні', 'рівнів'])}.`,
      );
    }
  }
  if (previousLevel !== null && previousLevel !== level) {
    parts.push(`Попередній рівень: ${previousLevel}.`);
  }
  return parts.join(' ');
}

/** Як результат вплинув на план. */
function describePlan({ attempt, hasPlan, canGenerate }: ResultPanelProps): string {
  if (attempt.level === null) return '';
  if (hasPlan) return attempt.requiredLevel === null ? '' : 'Дорожню карту оновлено.';
  return canGenerate
    ? 'Оцінених тем уже достатньо, щоб сформувати дорожню карту.'
    : 'Щоб сформувати дорожню карту, перевірте ще хоча б одну початкову тему.';
}

const DEVELOPMENT = { to: '/goal', label: 'До мого розвитку' };

/** Куди піти після результату: вчити далі, якщо рівня бракує, або до наступного кроку карти. */
function linksFor({ attempt, hasPlan }: ResultPanelProps) {
  const { topic, level, requiredLevel } = attempt;
  const isBelow = level !== null && requiredLevel !== null && level < requiredLevel;
  return hasPlan && isBelow
    ? [{ to: `/goal/topics/${topic.key}`, label: 'Вивчити тему' }, DEVELOPMENT]
    : [DEVELOPMENT];
}

export function ResultPanel(props: ResultPanelProps) {
  const { attempt, next, onStart, onStale } = props;
  const action = useAttemptAction(onStale);
  const { run, isPending } = action;
  const plan = describePlan(props);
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
          {titleOf(attempt)}
        </h2>
      </div>
      {attempt.level !== null && (
        <div className="grid gap-2">
          <p className="flex items-baseline gap-2">
            <span className="text-sm text-muted">Ваш рівень</span>{' '}
            <span className="text-3xl font-bold tracking-tight">{attempt.level} з 5</span>
          </p>
          <LevelBar current={attempt.level} required={attempt.requiredLevel ?? undefined} />
        </div>
      )}
      <div className="grid gap-1 text-muted">
        <p>{describe(attempt)}</p>
        {plan && <p>{plan}</p>}
      </div>
      <AttemptError action={action} />
      <div className="flex flex-wrap gap-2.5">
        {next && (
          <Button disabled={isPending} onClick={() => void run('', { topic: next.key }, onStart)}>
            Далі: {next.name}
          </Button>
        )}
        {linksFor(props).map(({ to, label }, index) => (
          // Спроби вже немає, тому «Назад» не має вести на цей екран.
          <ButtonLink
            key={to}
            to={to}
            replace
            variant={next || index > 0 ? 'secondary' : 'primary'}
          >
            {label}
          </ButtonLink>
        ))}
      </div>
    </Panel>
  );
}

import { useState } from 'react';
import { Button, ButtonLink } from '../components/Button';
import { WarningNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { QuestionForm } from './QuestionForm';
import type { Attempt, Question } from './types';
import { useAttemptAction } from './useAttemptAction';

interface QuestionPanelProps {
  attempt: Attempt;
  question: Question;
  /** Куди вийти, не перериваючи спробу. */
  exitTo: string;
  onChange: (attempt: Attempt) => void;
  onAborted: () => void;
  onStale: () => void;
}

/** Поточне питання спроби. Для кожного питання потрібен новий key. */
export function QuestionPanel({
  attempt,
  question,
  exitTo,
  onChange,
  onAborted,
  onStale,
}: QuestionPanelProps) {
  const [isAborting, setIsAborting] = useState(false);
  // Після скасування фокус повертаємо на кнопку, з якої почали.
  const [wasAsked, setWasAsked] = useState(false);
  const { run, isPending, error } = useAttemptAction(onStale);

  return (
    <Panel aria-labelledby="attempt-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-4 sm:px-6">
        <h2 id="attempt-title" className="text-lg font-bold tracking-tight">
          {attempt.topic.name}
        </h2>
        <p className="text-sm text-muted">
          Питання {attempt.answeredCount + 1}, усього від 4 до 9
        </p>
      </div>
      {/* Нижче за 0 рівень не впаде, тому попереджаємо лише про вищий. */}
      {attempt.answeredCount === 0 && !!attempt.previousLevel && (
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <WarningNotice>
            Ваш поточний рівень: {attempt.previousLevel}. Новий результат замінить його, навіть якщо
            він нижчий.
          </WarningNotice>
        </div>
      )}
      <QuestionForm
        question={question}
        isPending={isPending}
        error={error?.message ?? null}
        onAnswer={(selected) =>
          void run(`/${attempt.id}/answers`, { questionId: question.id, selected }, onChange)
        }
      />
      <div className="border-t border-line px-5 py-3 sm:px-6">
        {isAborting ? (
          <div className="grid gap-3 py-1">
            <WarningNotice>
              Перервати перевірку? Відповіді цієї спроби не дадуть оцінки, а попередній рівень не
              зміниться.
            </WarningNotice>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                disabled={isPending}
                onClick={() => void run(`/${attempt.id}/abort`, {}, onAborted)}
              >
                Так, перервати
              </Button>
              <Button
                variant="quiet"
                autoFocus
                disabled={isPending}
                onClick={() => setIsAborting(false)}
              >
                Продовжити перевірку
              </Button>
            </div>
          </div>
        ) : (
          <div className="-mx-4 flex flex-wrap">
            <ButtonLink to={exitTo} variant="quiet">
              Продовжити пізніше
            </ButtonLink>
            <Button
              variant="quiet"
              autoFocus={wasAsked}
              disabled={isPending}
              onClick={() => {
                setWasAsked(true);
                setIsAborting(true);
              }}
            >
              Перервати без результату
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

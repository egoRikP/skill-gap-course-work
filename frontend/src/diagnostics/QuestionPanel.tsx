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

const CONFIRMATIONS = {
  abort: {
    text: 'Перервати перевірку? Відповіді цієї спроби не дадуть оцінки, а попередній рівень не зміниться.',
    button: 'Так, перервати',
  },
  restart: {
    text: 'Почати тему заново? Відповіді цієї спроби не буде враховано.',
    button: 'Так, почати заново',
  },
};

/** Поточне питання спроби. Для кожного питання потрібен новий key. */
export function QuestionPanel({
  attempt,
  question,
  exitTo,
  onChange,
  onAborted,
  onStale,
}: QuestionPanelProps) {
  const [confirming, setConfirming] = useState<keyof typeof CONFIRMATIONS | null>(null);
  // Після скасування фокус повертаємо на кнопку, з якої почали.
  const [lastAsked, setLastAsked] = useState<keyof typeof CONFIRMATIONS | null>(null);
  const ask = (action: keyof typeof CONFIRMATIONS) => {
    setLastAsked(action);
    setConfirming(action);
  };
  const { run, isPending, error } = useAttemptAction(onStale);

  return (
    <Panel aria-labelledby="attempt-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-4 sm:px-6">
        <h2 id="attempt-title" className="text-lg font-bold tracking-tight">
          {attempt.topic.name}
        </h2>
        <p className="text-sm text-muted">
          Питання {attempt.answeredCount + 1} · усього буде від 4 до 9
        </p>
      </div>
      <QuestionForm
        question={question}
        isPending={isPending}
        error={error?.message ?? null}
        onAnswer={(selected) =>
          void run(`/${attempt.id}/answers`, { questionId: question.id, selected }, onChange)
        }
      />
      <div className="border-t border-line px-5 py-3 sm:px-6">
        {confirming ? (
          <div className="grid gap-3 py-1">
            <WarningNotice>{CONFIRMATIONS[confirming].text}</WarningNotice>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                disabled={isPending}
                onClick={() =>
                  void run(
                    `/${attempt.id}/${confirming}`,
                    {},
                    confirming === 'abort' ? onAborted : onChange,
                  )
                }
              >
                {CONFIRMATIONS[confirming].button}
              </Button>
              <Button
                variant="quiet"
                autoFocus
                disabled={isPending}
                onClick={() => setConfirming(null)}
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
              autoFocus={lastAsked === 'abort'}
              disabled={isPending}
              onClick={() => ask('abort')}
            >
              Перервати без результату
            </Button>
            <Button
              variant="quiet"
              autoFocus={lastAsked === 'restart'}
              disabled={isPending}
              onClick={() => ask('restart')}
            >
              Почати заново
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

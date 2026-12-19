import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { CodeText } from '../components/CodeText';
import { ErrorNotice, WarningNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import type { Attempt, Question } from './types';
import { useAttemptAction } from './useAttemptAction';

interface QuestionPanelProps {
  attempt: Attempt;
  question: Question;
  onChange: (attempt: Attempt) => void;
  onAborted: () => void;
  onStale: () => void;
}

const CONFIRMATIONS = {
  abort: {
    text: 'Перервати діагностику? Відповіді цієї спроби не дадуть оцінки, а попередній рівень не зміниться.',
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
  onChange,
  onAborted,
  onStale,
}: QuestionPanelProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<keyof typeof CONFIRMATIONS | null>(null);
  const { run, isPending, error } = useAttemptAction(onStale);
  const prompt = useRef<HTMLDivElement>(null);
  const isMultiple = question.format === 'MULTIPLE';

  // Нове питання замінює попереднє разом із кнопкою, тому фокус переводимо на нього.
  useEffect(() => prompt.current?.focus(), []);

  const toggle = (key: string) => {
    if (!isMultiple) setSelected([key]);
    else if (selected.includes(key)) setSelected(selected.filter((item) => item !== key));
    else setSelected([...selected, key]);
  };
  const answer = (keys: string[]) =>
    run(`/${attempt.id}/answers`, { questionId: question.id, selected: keys }, onChange);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (selected.length > 0) void answer(selected);
  };

  return (
    <Panel aria-labelledby="attempt-title" className="max-w-3xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-4 sm:px-6">
        <h2 id="attempt-title" className="text-lg font-bold tracking-tight">
          {attempt.topic.name}
        </h2>
        <p className="text-sm text-muted">
          Питання {attempt.answeredCount + 1} · усього буде від 4 до 9
        </p>
      </div>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:p-6">
        <div
          ref={prompt}
          id="question-prompt"
          tabIndex={-1}
          className="min-w-0 font-semibold outline-none sm:text-base"
        >
          <CodeText>{question.prompt}</CodeText>
        </div>
        <div
          role={isMultiple ? 'group' : 'radiogroup'}
          aria-labelledby="question-prompt"
          aria-describedby="question-hint"
          className="grid min-w-0 gap-2"
        >
          <p id="question-hint" className="text-sm text-muted">
            {isMultiple ? 'Оберіть усі правильні варіанти' : 'Оберіть один варіант'}
          </p>
          {question.options.map(({ key, text }) => (
            <label
              key={key}
              className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-control border border-line px-3.5 py-2.5 hover:border-primary has-checked:border-primary has-checked:bg-tint"
            >
              <input
                type={isMultiple ? 'checkbox' : 'radio'}
                name="answer"
                checked={selected.includes(key)}
                disabled={isPending}
                onChange={() => toggle(key)}
                className="mt-0.5 size-4.5 shrink-0 accent-primary"
              />
              <span className="min-w-0 break-words">
                <CodeText>{text}</CodeText>
              </span>
            </label>
          ))}
        </div>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" disabled={isPending || selected.length === 0}>
            {isPending ? 'Надсилання…' : 'Відповісти'}
          </Button>
          <Button variant="secondary" disabled={isPending} onClick={() => void answer([])}>
            Не знаю
          </Button>
        </div>
      </form>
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
                Продовжити тему
              </Button>
            </div>
          </div>
        ) : (
          <div className="-mx-4 flex flex-wrap">
            <Button variant="quiet" disabled={isPending} onClick={() => setConfirming('abort')}>
              Перервати
            </Button>
            <Button variant="quiet" disabled={isPending} onClick={() => setConfirming('restart')}>
              Почати заново
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

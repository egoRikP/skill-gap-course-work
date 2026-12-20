import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { CodeText } from '../components/CodeText';
import { ErrorNotice } from '../components/Notice';
import type { Question } from './types';

interface QuestionFormProps {
  question: Question;
  isPending: boolean;
  error: string | null;
  submitLabel?: string;
  /** Порожній вибір — «Не знаю». */
  onAnswer: (selected: string[]) => void;
}

/** Питання з варіантами для діагностики та практики. Для кожного питання потрібен новий key. */
export function QuestionForm({
  question,
  isPending,
  error,
  submitLabel = 'Відповісти',
  onAnswer,
}: QuestionFormProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const prompt = useRef<HTMLDivElement>(null);
  const isMultiple = question.format === 'MULTIPLE';

  // Нове питання замінює попереднє разом із кнопкою, тому фокус переводимо на нього.
  useEffect(() => prompt.current?.focus(), []);

  const toggle = (key: string) => {
    if (!isMultiple) setSelected([key]);
    else if (selected.includes(key)) setSelected(selected.filter((item) => item !== key));
    else setSelected([...selected, key]);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (selected.length > 0) onAnswer(selected);
  };

  return (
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
          {isMultiple ? 'Правильних варіантів щонайменше два' : 'Оберіть один варіант'}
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
          {isPending ? 'Надсилання…' : submitLabel}
        </Button>
        <Button variant="secondary" disabled={isPending} onClick={() => onAnswer([])}>
          Не знаю
        </Button>
      </div>
    </form>
  );
}

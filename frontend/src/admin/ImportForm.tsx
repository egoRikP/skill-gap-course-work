import { useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, request } from '../api';
import { Button } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
import { formatNumber } from '../format';
import { IssueList } from './IssueList';
import type { ImportCounts, ImportKind } from './types';

/** Таке саме обмеження має сервер. */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ROWS: Record<string, string> = {
  professions: 'Професії',
  skills: 'Навички',
  topics: 'Теми',
  profiles: 'Профілі',
  questions: 'Питання',
  materials: 'Матеріали',
  vacancies: 'Вакансії',
};

type Outcome =
  | { status: 'success'; fileName: string; result: Record<string, ImportCounts> }
  | { status: 'error'; error: ApiError };

interface ImportFormProps {
  kind: ImportKind;
  label: string;
  hint: string;
  /** Одночасно виконується лише один імпорт. */
  disabled: boolean;
  onPendingChange: (isPending: boolean) => void;
  onImported: () => void;
}

export function ImportForm({
  kind,
  label,
  hint,
  disabled,
  onPendingChange,
  onImported,
}: ImportFormProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isPending, setIsPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const file = input.current?.files?.[0];
    const problem = checkFile(file);
    if (!file || problem) {
      setOutcome({ status: 'error', error: new ApiError(problem ?? '') });
      input.current?.focus();
      return;
    }

    setOutcome(null);
    setIsPending(true);
    onPendingChange(true);
    try {
      const { result } = await request<{ result: Record<string, ImportCounts> }>(
        `/admin/import/${kind}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: file },
      );
      setOutcome({ status: 'success', fileName: file.name, result });
      onImported();
    } catch (cause) {
      const error =
        cause instanceof ApiError ? cause : new ApiError('Не вдалося імпортувати файл.');
      setOutcome({ status: 'error', error });
    } finally {
      // Виправлений на диску файл браузер не прочитає, доки його не вибрати знову.
      if (input.current) input.current.value = '';
      setIsPending(false);
      onPendingChange(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      className="grid grid-cols-1 gap-3 px-5 py-4 sm:px-6"
    >
      <div>
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          ref={input}
          id={id}
          type="file"
          accept=".json,application/json"
          aria-describedby={`${id}-hint`}
          disabled={disabled}
          onChange={() => setOutcome(null)}
          className="min-h-11 min-w-0 flex-[1_1_220px] rounded-control border border-control bg-surface text-sm file:mr-3 file:min-h-11 file:border-0 file:bg-tint file:px-3.5 file:font-semibold file:text-primary disabled:opacity-60"
        />
        <Button type="submit" variant="secondary" disabled={disabled}>
          {isPending ? 'Імпортуємо…' : 'Імпортувати'}
        </Button>
      </div>
      <div role="status" className="empty:hidden">
        {isPending && <p className="text-sm text-muted">Перевіряємо та зберігаємо дані…</p>}
        {outcome?.status === 'success' && <Report {...outcome} />}
      </div>
      {outcome?.status === 'error' && (
        <ErrorNotice>
          <p className="font-semibold">{outcome.error.message}</p>
          {outcome.error.issues.length > 0 && (
            <>
              <p>Жодних даних не змінено. Виправте файл і виберіть його знову.</p>
              <IssueList issues={outcome.error.issues} />
            </>
          )}
        </ErrorNotice>
      )}
    </form>
  );
}

function checkFile(file: File | undefined): string | null {
  if (!file) return 'Виберіть файл JSON.';
  if (!file.name.toLowerCase().endsWith('.json')) return 'Потрібен файл із розширенням .json.';
  if (file.size > MAX_FILE_SIZE) return 'Файл завеликий: можна до 10 МБ.';
  return null;
}

const CELL =
  'px-1 py-2 text-right sm:px-2 tabular-nums first:pl-0 first:text-left last:pr-0 sm:first:pl-0 sm:last:pr-0';

function Report({ fileName, result }: { fileName: string; result: Record<string, ImportCounts> }) {
  const rows = Object.entries(result);
  if (rows.every(([, { created, updated }]) => created + updated === 0)) {
    return <p className="font-semibold wrap-anywhere">Змін не виявлено: {fileName}</p>;
  }
  // Розділи, яких немає у файлі, у звіті зайві.
  const present = rows.filter(
    ([, { created, updated, unchanged }]) => created + updated + unchanged > 0,
  );
  return (
    <>
      <p className="font-semibold wrap-anywhere">Імпорт завершено: {fileName}</p>
      <table className="mt-1.5 w-full max-w-lg text-sm">
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            {['Дані', 'Створено', 'Оновлено', 'Без змін'].map((title) => (
              <th key={title} scope="col" className={`${CELL} font-semibold`}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {present.map(([key, { created, updated, unchanged }]) => (
            <tr key={key}>
              <th scope="row" className={`${CELL} font-semibold`}>
                {ROWS[key] ?? key}
              </th>
              <td className={CELL}>{formatNumber(created)}</td>
              <td className={CELL}>{formatNumber(updated)}</td>
              <td className={CELL}>{formatNumber(unchanged)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

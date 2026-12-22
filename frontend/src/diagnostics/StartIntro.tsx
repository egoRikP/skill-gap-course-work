import { useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import type { StartCheck } from './types';
import { useStartCheckAction } from './useStartCheckAction';

interface StartIntroProps {
  /** Ще не оцінені теми цілі. */
  topics: { key: string; name: string }[];
  onStarted: (startCheck: StartCheck) => void;
  onStale: () => void;
  /** Додаткова дія поруч із головною. */
  children?: ReactNode;
}

/** Початок стартової перевірки: незнайомі теми позначають тут, і питань із них не буде. */
export function StartIntro({ topics, onStarted, onStale, children }: StartIntroProps) {
  const [notStudied, setNotStudied] = useState<string[]>([]);
  const { run, isPending, error } = useStartCheckAction(onStarted, onStale);
  const toggle = (key: string) =>
    setNotStudied(
      notStudied.includes(key) ? notStudied.filter((item) => item !== key) : [...notStudied, key],
    );
  const isAllNew = notStudied.length === topics.length;
  return (
    <Panel aria-labelledby="start-title" className="grid gap-5 border-primary p-5 sm:p-6">
      <div>
        <p className="text-sm font-semibold text-primary">Наступний крок</p>
        <h2 id="start-title" className="mt-0.5 text-xl font-bold tracking-tight sm:text-[23px]">
          Стартова перевірка
        </h2>
        <p className="mt-1 text-muted">
          До 14 питань з усіх тем цілі. Після них покажемо, з чого почати. Завершити можна
          будь-коли.
        </p>
      </div>
      <fieldset className="min-w-0">
        <legend className="font-semibold">Чого ви ще не вивчали?</legend>
        <p className="text-sm text-muted">
          Позначте такі теми, і питань із них не буде. Якщо сумніваєтеся, не позначайте.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {topics.map(({ key, name }) => (
            <label
              key={key}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-line px-3.5 py-2 text-sm font-semibold hover:border-primary has-checked:border-primary has-checked:bg-tint has-checked:text-primary"
            >
              <input
                type="checkbox"
                checked={notStudied.includes(key)}
                disabled={isPending}
                onChange={() => toggle(key)}
                className="size-4.5 shrink-0 accent-primary"
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="flex flex-wrap gap-2.5">
        <Button disabled={isPending} onClick={() => void run('', { notStudied })}>
          {isAllNew ? 'Показати дорожню карту' : 'Почати перевірку'}
        </Button>
        {children}
      </div>
    </Panel>
  );
}

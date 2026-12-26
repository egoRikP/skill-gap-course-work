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

/** Стільки питань щонайбільше ставить сервер: по два на тему, але не більше 24. */
const maxQuestions = (topicCount: number) => Math.min(24, topicCount * 2);

/** Початок стартової перевірки: питання будуть лише з позначених тем та їхніх основ. */
export function StartIntro({ topics, onStarted, onStale, children }: StartIntroProps) {
  const [studied, setStudied] = useState<string[]>([]);
  const { run, isPending, error } = useStartCheckAction(onStarted, onStale);
  const toggle = (key: string) =>
    setStudied(studied.includes(key) ? studied.filter((item) => item !== key) : [...studied, key]);
  const isAll = studied.length === topics.length;
  return (
    <Panel aria-labelledby="start-title" className="grid gap-5 border-primary p-5 sm:p-6">
      <div>
        <p className="text-sm font-semibold text-primary">Наступний крок</p>
        <h2 id="start-title" className="mt-0.5 text-xl font-bold tracking-tight sm:text-[23px]">
          Стартова перевірка
        </h2>
        <p className="mt-1 text-muted">
          До {maxQuestions(topics.length)} питань, щоб визначити, з чого почати. Перевірку можна
          пройти один раз, а перерватися й продовжити — будь-коли.
        </p>
      </div>
      <fieldset className="min-w-0">
        <legend className="font-semibold">Що ви вже вивчали?</legend>
        <p className="text-sm text-muted">
          Позначте теми, навіть якщо не впевнені: питання будуть лише з них і їхніх основ. Решта
          потрапить у карту як «Ще не вивчали».
        </p>
        <Button
          variant="secondary"
          disabled={isPending}
          onClick={() => setStudied(isAll ? [] : topics.map(({ key }) => key))}
          className="mt-3"
        >
          {isAll ? 'Зняти всі позначки' : 'Позначити всі'}
        </Button>
        <div className="mt-3 flex flex-wrap gap-2">
          {topics.map(({ key, name }) => (
            <label
              key={key}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-line px-3.5 py-2 text-sm font-semibold hover:border-primary has-checked:border-primary has-checked:bg-tint has-checked:text-primary"
            >
              <input
                type="checkbox"
                checked={studied.includes(key)}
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
        <Button disabled={isPending} onClick={() => void run('', { studied })}>
          {studied.length === 0 ? 'Показати дорожню карту' : 'Почати перевірку'}
        </Button>
        {children}
      </div>
    </Panel>
  );
}

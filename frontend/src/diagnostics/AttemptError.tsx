import { useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { ErrorNotice, WarningNotice } from '../components/Notice';
import type { AttemptAction } from './useAttemptAction';

/**
 * Чому дію зі спробою не виконано. Показуємо поруч із натиснутою кнопкою: вона на мить
 * вимикається і втрачає фокус, тому переводимо його сюди.
 */
export function AttemptError({ action, className }: { action: AttemptAction; className?: string }) {
  const { error, openActive, dismiss } = action;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!error) return;
    box.current?.focus({ preventScroll: true });
    // Сам фокус не докручує частково видимого блока.
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  if (!error) return null;
  return (
    <div
      ref={box}
      tabIndex={-1}
      className={`scroll-mt-20 scroll-mb-4 outline-none ${className ?? ''}`}
    >
      {error.hasActiveAttempt ? (
        <div role="alert" className="grid gap-3">
          <WarningNotice>{error.message}.</WarningNotice>
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={openActive}>Відкрити незавершену</Button>
            <Button variant="quiet" onClick={dismiss}>
              Залишитися тут
            </Button>
          </div>
        </div>
      ) : (
        <ErrorNotice>{error.message}</ErrorNotice>
      )}
    </div>
  );
}

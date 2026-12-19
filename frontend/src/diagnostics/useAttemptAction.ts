import { useState } from 'react';
import { ApiError, send } from '../api';
import type { Attempt } from './types';

/** Стан на сервері вже інший, наприклад через другу вкладку: його треба перечитати. */
const STALE_CODES = new Set([
  'ACTIVE_ATTEMPT_EXISTS',
  'ATTEMPT_FINISHED',
  'ATTEMPT_NOT_FOUND',
  'QUESTION_CHANGED',
]);

/** Надсилає дію зі спробою; одночасно виконується лише одна. */
export function useAttemptAction(onStale: () => void) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (path: string, data: object, onSuccess: (attempt: Attempt) => void) => {
    setError(null);
    setIsPending(true);
    try {
      const { attempt } = await send<{ attempt: Attempt }>(
        'POST',
        `/diagnostics/attempts${path}`,
        data,
      );
      setIsPending(false);
      onSuccess(attempt);
    } catch (cause) {
      setIsPending(false);
      if (cause instanceof ApiError && STALE_CODES.has(cause.code ?? '')) return onStale();
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося виконати дію.');
    }
  };

  return { run, isPending, error };
}

import { useState } from 'react';
import { ApiError, send } from '../api';
import type { StartCheck } from './types';

/** Стан на сервері вже інший, наприклад через другу вкладку: його треба перечитати. */
const STALE_CODES = new Set(['QUESTION_CHANGED', 'START_CHECK_FINISHED']);

/** Надсилає дію зі стартовою перевіркою; одночасно виконується лише одна. */
export function useStartCheckAction(
  onSuccess: (startCheck: StartCheck) => void,
  onStale: () => void,
) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (path: '' | '/answers' | '/skip' | '/finish', data: object = {}) => {
    setError(null);
    setIsPending(true);
    try {
      const { startCheck } = await send<{ startCheck: StartCheck }>(
        'POST',
        `/diagnostics/start-check${path}`,
        data,
      );
      setIsPending(false);
      onSuccess(startCheck);
    } catch (cause) {
      setIsPending(false);
      if (cause instanceof ApiError && STALE_CODES.has(cause.code ?? '')) return onStale();
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося виконати дію.');
    }
  };
  return { run, isPending, error };
}

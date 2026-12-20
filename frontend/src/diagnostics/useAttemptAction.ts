import { useState } from 'react';
import { ApiError, send } from '../api';
import type { Attempt } from './types';

/** Стан на сервері вже інший, наприклад через другу вкладку: його треба перечитати. */
const STALE_CODES = new Set(['ATTEMPT_FINISHED', 'ATTEMPT_NOT_FOUND', 'QUESTION_CHANGED']);

interface ActionError {
  message: string;
  /** Тема, яку намагалися почати: поруч із нею показуємо помилку. */
  topic: string | undefined;
  /** Не завершено діагностику іншої теми. */
  hasActiveAttempt: boolean;
}

export type AttemptAction = ReturnType<typeof useAttemptAction>;

/**
 * Надсилає дію зі спробою; одночасно виконується лише одна.
 * openActive показує поточну спробу за даними сервера.
 */
export function useAttemptAction(openActive: () => void) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);

  const run = async (
    path: string,
    data: { topic?: string; questionId?: number; selected?: string[] },
    onSuccess: (attempt: Attempt) => void,
  ) => {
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
      const code = cause instanceof ApiError ? cause.code : undefined;
      if (code && STALE_CODES.has(code)) return openActive();
      setError({
        message: cause instanceof ApiError ? cause.message : 'Не вдалося виконати дію.',
        topic: data.topic,
        hasActiveAttempt: code === 'ACTIVE_ATTEMPT_EXISTS',
      });
    }
  };

  return { run, isPending, error, openActive, dismiss: () => setError(null) };
}

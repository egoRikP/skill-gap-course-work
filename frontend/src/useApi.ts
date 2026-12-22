import { useEffect, useState } from 'react';
import { request } from './api';

export type ApiState<T> =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'success'; data: T };

type Result<T> = { key: string } & ({ status: 'error' } | { status: 'success'; data: T });

/** Завантажує дані GET-запитом. Відповідь на застарілий запит відкидається; null — запиту немає. */
export function useApi<T>(path: string | null): ApiState<T> {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result<T>>();
  const key = `${attempt} ${path}`;

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    request<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, status: 'success', data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, status: 'error' });
      });
    return () => controller.abort();
  }, [key, path]);

  if (result?.key !== key) return { status: 'loading' };
  if (result.status === 'error') return { status: 'error', retry: () => setAttempt(attempt + 1) };
  return { status: 'success', data: result.data };
}

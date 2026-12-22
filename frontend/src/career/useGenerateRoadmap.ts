import { useState } from 'react';
import { ApiError, send } from '../api';
import type { Roadmap } from './types';

/** Формує дорожню карту; умову перевіряє сервер. */
export function useGenerateRoadmap(onGenerated: (roadmap: Roadmap) => void) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setError(null);
    setIsPending(true);
    try {
      onGenerated((await send<{ roadmap: Roadmap }>('POST', '/career/roadmap')).roadmap);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося сформувати дорожню карту.');
      setIsPending(false);
    }
  };
  return { generate, isPending, error };
}

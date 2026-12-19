import type { Question } from '../diagnostics/types';

export interface Practice {
  topic: { key: string; name: string };
  /** Версія показаних питань; повертається серверу разом із відповідями. */
  revision: string;
  questions: Question[];
}

export interface PracticeResult {
  correctCount: number;
  total: number;
  questions: (Question & {
    /** Порожній — питання пропущено. */
    selected: string[];
    correct: string[];
    isCorrect: boolean;
    explanation: string | null;
    source: string;
  })[];
}

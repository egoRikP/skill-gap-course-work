import type { Question } from '../diagnostics/types';

export interface Practice {
  topic: { key: string; name: string };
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

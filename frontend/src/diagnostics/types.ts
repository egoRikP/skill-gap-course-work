export interface Question {
  id: number;
  format: 'SINGLE' | 'MULTIPLE';
  prompt: string;
  options: { key: string; text: string }[];
}

export interface Attempt {
  id: number;
  topic: { key: string; name: string };
  /** Рівень, потрібний для поточної цілі; null, якщо тема до неї не входить. */
  requiredLevel: number | null;
  status: 'ACTIVE' | 'COMPLETED' | 'ABORTED';
  answeredCount: number;
  question: Question | null;
  /** null — спроба не дала оцінки; 0 — рівень 1 не підтверджено. */
  level: number | null;
  /** Рівень, підтверджений до цієї спроби; null, якщо тему ще не оцінювали. */
  previousLevel: number | null;
}

export interface StartQuestion extends Question {
  /** Назва теми. */
  topic: string;
}

/** Коротка стартова перевірка всієї цілі. */
export interface StartCheck {
  status: 'ACTIVE' | 'COMPLETED';
  answeredCount: number;
  maxQuestions: number;
  /** Чи є вже з чого скласти карту, якщо завершити зараз. */
  canFinish: boolean;
  question: StartQuestion | null;
}

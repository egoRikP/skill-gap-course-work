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
  /** У результаті повторної діагностики — рівень до неї; інакше null. */
  previousLevel: number | null;
}

export interface ImportIssue {
  /** Місце у файлі, наприклад topics[2].skill; порожнє — файл загалом. */
  path: string;
  message: string;
}

/** Пакет відхилено повністю; issues містить усі знайдені проблеми. */
export class ImportError extends Error {
  constructor(readonly issues: ImportIssue[]) {
    super('Пакет імпорту відхилено');
    this.name = 'ImportError';
  }
}

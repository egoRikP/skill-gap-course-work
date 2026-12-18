import type { ValidationIssue } from '../validation.js';

export type ImportIssue = ValidationIssue;

/** Пакет відхилено повністю; issues містить усі знайдені проблеми. */
export class ImportError extends Error {
  constructor(readonly issues: ImportIssue[]) {
    super('Пакет імпорту відхилено');
    this.name = 'ImportError';
  }
}

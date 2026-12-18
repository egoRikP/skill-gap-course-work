import { z } from 'zod';

z.config(z.locales.uk());

export { z };

export interface ValidationIssue {
  /** Місце в даних, наприклад topics[2].skill; порожнє — дані загалом. */
  path: string;
  message: string;
}

export function toIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({ path: formatPath(issue.path), message: issue.message }));
}

function formatPath(path: PropertyKey[]): string {
  return path.reduce<string>((result, part) => {
    if (typeof part === 'number') return `${result}[${part}]`;
    return result ? `${result}.${String(part)}` : String(part);
  }, '');
}

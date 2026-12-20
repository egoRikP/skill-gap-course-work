import type { ErrorRequestHandler, RequestHandler } from 'express';
import { toIssues, type ValidationIssue, type z } from './validation.js';

/** Очікувана помилка API: code — для клієнта, message — для користувача. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: ValidationIssue[],
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new HttpError(400, 'VALIDATION_ERROR', 'Некоректні дані', toIssues(result.error));
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Захист від CSRF: запити, що змінюють стан, приймаємо лише зі сторінок застосунку. */
export function checkOrigin(origins: readonly string[]): RequestHandler {
  return (req, _res, next) => {
    if (!SAFE_METHODS.has(req.method) && !origins.includes(req.get('origin') ?? '')) {
      throw new HttpError(403, 'INVALID_ORIGIN', 'Запит із недозволеного джерела');
    }
    next();
  };
}

export const notFound: RequestHandler = () => {
  throw new HttpError(404, 'NOT_FOUND', 'Не знайдено');
};

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof HttpError) {
    const { status, code, message, issues } = error;
    res.status(status).json({ error: { code, message, issues } });
    return;
  }
  // Помилки розбору запиту: некоректний JSON, завеликий розмір, зіпсоване кодування адреси.
  if (error.status === 413) {
    res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Завеликий обсяг даних' } });
    return;
  }
  const isBadBody = error.expose === true && error.status >= 400 && error.status < 500;
  if (isBadBody || error instanceof URIError) {
    res
      .status(isBadBody ? error.status : 400)
      .json({ error: { code: 'BAD_REQUEST', message: 'Не вдалося прочитати запит' } });
    return;
  }
  console.error(error);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Внутрішня помилка сервера' } });
};

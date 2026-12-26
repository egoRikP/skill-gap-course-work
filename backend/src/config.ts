import { randomBytes } from 'node:crypto';
import type { GoogleConfig } from './auth/google.js';

const DEFAULT_PORT = 3000;

export function parsePort(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return DEFAULT_PORT;

  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT має бути цілим числом від 1 до 65535, отримано: "${value}"`);
  }
  return port;
}

/** Скільки проксі стоїть перед сервером: від цього залежить обмеження спроб входу за IP. */
export function parseTrustProxy(value: string | undefined): number {
  const count = Number(value?.trim() || 0);
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`TRUST_PROXY має бути кількістю проксі (0, 1, …), отримано: "${value}"`);
  }
  return count;
}

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Не задано змінну середовища ${name} (див. .env.example)`);
  return value;
}

/** Адреса frontend: лише з неї дозволено запити, що змінюють стан. */
export function parseAppOrigin(value: string | undefined): string {
  const origin = value?.trim() || 'http://localhost:5173';
  if (!/^https?:/.test(origin) || !URL.canParse(origin) || new URL(origin).origin !== origin) {
    throw new Error(`APP_ORIGIN має бути адресою без шляху, наприклад https://example.com, отримано: "${origin}"`);
  }
  return origin;
}

const MIN_SECRET_LENGTH = 32;

/**
 * Ключ підпису access-токенів. Якщо його не задано, створюємо новий для цього запуску:
 * після перезапуску браузер непомітно отримає новий access-токен за refresh-токеном.
 */
export function parseJwtSecret(value: string | undefined): string {
  const secret = value?.trim();
  if (!secret) return randomBytes(32).toString('base64url');
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET має містити щонайменше ${MIN_SECRET_LENGTH} символи`);
  }
  return secret;
}

/** Вхід через Google необов'язковий, але один ключ без другого — помилка налаштування. */
export function parseGoogleConfig(
  id: string | undefined,
  secret: string | undefined,
): GoogleConfig | undefined {
  const clientId = id?.trim();
  const clientSecret = secret?.trim();
  if (!clientId && !clientSecret) return undefined;
  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID і GOOGLE_CLIENT_SECRET потрібно задати разом');
  }
  return { clientId, clientSecret };
}

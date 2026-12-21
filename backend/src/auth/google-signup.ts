import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { cookieOptions, readCookie } from './cookie.js';
import type { GoogleAccount } from './google.js';

/** Стільки часу є, щоб підтвердити створення акаунта. */
export const SIGNUP_TTL_MS = 10 * 60 * 1000;
const COOKIE = { name: 'google_signup', path: '/api/auth/google' };

export interface GoogleSignup {
  account: GoogleAccount;
  /** Сторінка, яку хотів відкрити гість. */
  from: string;
}

/**
 * Перевірені акаунти Google, що чекають згоди на створення профілю. У cookie — лише випадковий
 * ключ, а запис зникає після першого використання, тому повторити підтвердження не можна.
 * Зберігаються в пам'яті: сервер один, а після перезапуску вхід достатньо почати знову.
 */
export class GoogleSignups {
  readonly #pending = new Map<string, GoogleSignup & { expiresAt: number }>();
  readonly #appOrigin: string;

  constructor(appOrigin: string) {
    this.#appOrigin = appOrigin;
  }

  save(res: Response, signup: GoogleSignup): void {
    const now = Date.now();
    for (const [key, { expiresAt }] of this.#pending) {
      if (expiresAt <= now) this.#pending.delete(key);
    }
    const key = randomBytes(32).toString('base64url');
    this.#pending.set(key, { ...signup, expiresAt: now + SIGNUP_TTL_MS });
    res.cookie(COOKIE.name, key, {
      ...cookieOptions(this.#appOrigin),
      path: COOKIE.path,
      maxAge: SIGNUP_TTL_MS,
    });
  }

  find(req: Request): GoogleSignup | null {
    const signup = this.#pending.get(readCookie(req, COOKIE.name) ?? '');
    return signup && signup.expiresAt > Date.now() ? signup : null;
  }

  /** Повертає запис і одразу видаляє його разом із cookie. */
  take(req: Request, res: Response): GoogleSignup | null {
    const signup = this.find(req);
    const key = readCookie(req, COOKIE.name);
    if (key) {
      this.#pending.delete(key);
      res.clearCookie(COOKIE.name, { ...cookieOptions(this.#appOrigin), path: COOKIE.path });
    }
    return signup;
  }
}

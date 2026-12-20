const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const CLEANUP_SIZE = 1000;

/**
 * Обмежує підбір пароля. Лічильники зберігаються в пам'яті: сервер один,
 * а після перезапуску відлік починається заново.
 */
export class LoginLimit {
  readonly #attempts = new Map<string, { count: number; expiresAt: number }>();

  /** Рахує спробу до перевірки пароля, щоб одночасні запити не обійшли обмеження. */
  allow(key: string): boolean {
    const now = Date.now();
    if (this.#attempts.size >= CLEANUP_SIZE) {
      for (const [item, { expiresAt }] of this.#attempts) {
        if (expiresAt <= now) this.#attempts.delete(item);
      }
    }
    const current = this.#attempts.get(key);
    if (!current || current.expiresAt <= now) {
      this.#attempts.set(key, { count: 1, expiresAt: now + WINDOW_MS });
      return true;
    }
    current.count += 1;
    return current.count <= MAX_ATTEMPTS;
  }

  /** Успішний вхід обнуляє лічильник. */
  reset(key: string): void {
    this.#attempts.delete(key);
  }
}

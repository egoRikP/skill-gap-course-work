export interface User {
  id: number;
  email: string;
  role: 'USER' | 'ADMIN';
  /** Ім'я та фото Google, якщо сервер їх повертає. */
  name?: string | null;
  avatarUrl?: string | null;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface ApiIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly issues: ApiIssue[];

  /** status 0 — відповіді від сервера не було. */
  constructor(message: string, status = 0, code?: string, issues: ApiIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; issues?: ApiIssue[] };
}

const sessionEndListeners = new Set<() => void>();

/** Повідомляє, коли сервер відповів, що сесії вже немає. Повертає функцію відписки. */
export function onSessionEnd(listener: () => void): () => void {
  sessionEndListeners.add(listener);
  return () => void sessionEndListeners.delete(listener);
}

/**
 * Надсилає запит. Access-токен діє 15 хвилин, тому після 401 один раз
 * оновлює вхід і повторює запит: користувач цього не помічає.
 */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await requestOnce<T>(path, init);
  } catch (error) {
    if (!isUnauthenticated(error)) throw error;
    if (await refreshLogin()) {
      try {
        return await requestOnce<T>(path, init);
      } catch (retryError) {
        if (isUnauthenticated(retryError)) notifySessionEnd();
        throw retryError;
      }
    }
    notifySessionEnd();
    throw error;
  }
}

const isUnauthenticated = (error: unknown) =>
  error instanceof ApiError && error.code === 'UNAUTHENTICATED';
const notifySessionEnd = () => sessionEndListeners.forEach((notify) => notify());

/**
 * Запити, що змінюють cookie входу, виконуються по черзі в усіх вкладках:
 * інакше запізніле оновлення могло б скасувати вихід чи новий вхід.
 */
function exclusive<T>(run: () => Promise<T>): Promise<T> {
  return 'locks' in navigator ? navigator.locks.request('skill-gap-auth', run) : run();
}

let refreshing: Promise<boolean> | null = null;

/** Одне оновлення на всі запити сторінки; false — потрібно увійти знову. */
function refreshLogin(): Promise<boolean> {
  refreshing ??= exclusive(async () => {
    try {
      await requestOnce('/auth/refresh', { method: 'POST' });
      return true;
    } catch (error) {
      if (isUnauthenticated(error)) return false;
      // Вхід щойно оновив інший запит, нові cookie вже на місці.
      if (error instanceof ApiError && error.code === 'ALREADY_REFRESHED') return true;
      throw error;
    }
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function requestOnce<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch (cause) {
    if (init?.signal?.aborted) throw cause;
    throw new ApiError('Не вдалося з’єднатися із сервером. Перевірте підключення.');
  }
  if (response.status === 204) return undefined as T;

  // Проксі може відповісти не JSON, коли backend зупинено.
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const error = (body as ErrorBody | null)?.error;
    throw new ApiError(
      error?.message ?? 'Сервер тимчасово недоступний. Спробуйте пізніше.',
      response.status,
      error?.code,
      error?.issues,
    );
  }
  return body as T;
}

const withJson = (method: 'POST' | 'PUT', data?: unknown): RequestInit => ({
  method,
  ...(data !== undefined && {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }),
});

export function send<T>(method: 'POST' | 'PUT', path: string, data?: unknown): Promise<T> {
  return request<T>(path, withJson(method, data));
}

const sendAuth = <T>(path: string, data?: unknown) =>
  exclusive(() => requestOnce<T>(path, withJson('POST', data)));

/** Користувач поточної сесії або null для гостя. */
export async function fetchCurrentUser(signal?: AbortSignal): Promise<User | null> {
  try {
    return (await request<{ user: User }>('/auth/me', { signal })).user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function login(credentials: Credentials): Promise<User> {
  return (await sendAuth<{ user: User }>('/auth/login', credentials)).user;
}

export async function register(credentials: Credentials): Promise<User> {
  return (await sendAuth<{ user: User }>('/auth/register', credentials)).user;
}

/** Створює профіль для щойно перевіреного Google і повертає сторінку, яку хотів відкрити гість. */
export function confirmGoogleSignup(): Promise<{ from: string }> {
  return sendAuth('/auth/google/signup');
}

export function logout(): Promise<void> {
  return sendAuth('/auth/logout');
}

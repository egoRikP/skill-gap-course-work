export interface User {
  id: number;
  email: string;
  role: 'USER' | 'ADMIN';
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

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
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
    if (error?.code === 'UNAUTHENTICATED') sessionEndListeners.forEach((notify) => notify());
    throw new ApiError(
      error?.message ?? 'Сервер тимчасово недоступний. Спробуйте пізніше.',
      response.status,
      error?.code,
      error?.issues,
    );
  }
  return body as T;
}

export function send<T>(method: 'POST' | 'PUT', path: string, data?: unknown): Promise<T> {
  return request<T>(path, {
    method,
    ...(data !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
  });
}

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
  return (await send<{ user: User }>('POST', '/auth/login', credentials)).user;
}

export async function register(credentials: Credentials): Promise<User> {
  return (await send<{ user: User }>('POST', '/auth/register', credentials)).user;
}

export function logout(): Promise<void> {
  return send('POST', '/auth/logout');
}

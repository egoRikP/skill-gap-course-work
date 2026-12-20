import { describe, expect, it, vi } from 'vitest';
import { ApiError, login, logout, onSessionEnd, request, send } from './api';
import { errorReply, GUEST, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const REFRESH = '/api/auth/refresh';
const DATA = '/api/data';
const ok = { status: 200, body: { value: 1 } };

const calls = (path: string) => fetchMock.mock.calls.filter(([input]) => input === path).length;

/** Access-токен прострочено: дані доступні лише після оновлення. */
function expireAccess(refreshReply = { status: 204 }) {
  const answer = fetchMock.getMockImplementation()!;
  replies[DATA] = GUEST;
  replies[REFRESH] = refreshReply;
  fetchMock.mockImplementation((input, init) => {
    if (input === REFRESH) replies[DATA] = ok;
    return answer(input, init);
  });
}

describe('оновлення входу', () => {
  it('після 401 оновлює вхід і повторює той самий запит', async () => {
    expireAccess();
    expect(await send('POST', '/data', { answer: 'a' })).toEqual({ value: 1 });
    const bodies = fetchMock.mock.calls
      .filter(([input]) => input === DATA)
      .map(([, init]) => init!.body);
    expect(bodies).toEqual(['{"answer":"a"}', '{"answer":"a"}']);
  });

  it('для одночасних запитів оновлює вхід один раз', async () => {
    expireAccess();
    await Promise.all([request('/data'), request('/data'), request('/data')]);
    expect(calls(REFRESH)).toBe(1);
    expect(calls(DATA)).toBe(6);
  });

  it('якщо вхід щойно оновила інша вкладка, просто повторює запит', async () => {
    expireAccess(errorReply(409, 'ALREADY_REFRESHED', 'Вхід щойно оновлено') as { status: number });
    expect(await request('/data')).toEqual({ value: 1 });
  });

  it('коли вхід завершено, повідомляє про це один раз і не повторює запит', async () => {
    replies[DATA] = GUEST;
    const onEnd = vi.fn();
    const unsubscribe = onSessionEnd(onEnd);
    await expect(request('/data')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    unsubscribe();
    expect(onEnd).toHaveBeenCalledOnce();
    expect(calls(DATA)).toBe(1);
  });

  it('збій зв’язку під час оновлення не вважає виходом', async () => {
    replies[DATA] = GUEST;
    replies[REFRESH] = 'offline';
    const onEnd = vi.fn();
    const unsubscribe = onSessionEnd(onEnd);
    await expect(request('/data')).rejects.toMatchObject({ status: 0 });
    unsubscribe();
    expect(onEnd).not.toHaveBeenCalled();

    // Наступний запит може оновити вхід знову.
    expireAccess();
    expect(await request('/data')).toEqual({ value: 1 });
  });

  it('інші помилки та невдалий вхід не запускають оновлення', async () => {
    replies[DATA] = errorReply(403, 'FORBIDDEN', 'Недостатньо прав');
    replies['/api/auth/login'] = errorReply(401, 'INVALID_CREDENTIALS', 'Неправильний пароль');
    await expect(request('/data')).rejects.toBeInstanceOf(ApiError);
    await expect(login({ email: 'a@example.com', password: 'x' })).rejects.toBeInstanceOf(ApiError);
    expect(calls(REFRESH)).toBe(0);
  });

  it('вихід чекає на оновлення, розпочате в будь-якій вкладці', async () => {
    const queue: string[] = [];
    let last: Promise<unknown> = Promise.resolve();
    const lock = vi.fn((name: string, run: () => Promise<unknown>) => {
      queue.push(name);
      const result = last.then(run);
      last = result.catch(() => {});
      return result;
    });
    vi.stubGlobal('navigator', { locks: { request: lock } });
    replies['/api/auth/logout'] = { status: 204 };
    expireAccess();
    await Promise.all([request('/data'), logout()]);
    expect(queue).toEqual(['skill-gap-auth', 'skill-gap-auth']);
  });
});

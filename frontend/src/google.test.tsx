import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const USER = { id: 1, email: 'user@example.com', role: 'USER' };
const URL = 'https://accounts.google.com/o/oauth2/v2/auth?state=1';
const available = { status: 200, body: { available: true } };

const { fetchMock, replies } = setupApi();
const assign = vi.fn();
beforeEach(() => {
  assign.mockReset();
  vi.stubGlobal('location', { assign });
});

const bodyOf = (path: string) =>
  fetchMock.mock.calls.find(([input]) => input === path)?.[1]?.body as string | undefined;

describe('вхід через Google', () => {
  it('переходить на Google і пам’ятає сторінку, яку хотів відкрити гість', async () => {
    replies['/api/auth/google'] = available;
    replies['/api/auth/google/login'] = { status: 200, body: { url: URL } };
    open('/goal/roadmap?a=1#b');
    await userEvent.click(await screen.findByRole('button', { name: 'Увійти через Google' }));
    expect(JSON.parse(bodyOf('/api/auth/google/login')!)).toEqual({ from: '/goal/roadmap?a=1#b' });
    expect(assign).toHaveBeenCalledExactlyOnceWith(URL);
  });

  it('без налаштування або зв’язку кнопки немає, а форма працює', async () => {
    replies['/api/auth/google'] = { status: 200, body: { available: false } };
    open('/register');
    expect(await screen.findByLabelText('Пароль')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
  });

  it('показує помилку початку входу й дозволяє повторити', async () => {
    replies['/api/auth/google'] = available;
    replies['/api/auth/google/login'] = 'offline';
    open('/login');
    const button = await screen.findByRole('button', { name: 'Увійти через Google' });
    await userEvent.click(button);
    expect((await screen.findByRole('alert')).textContent).toContain('Не вдалося з’єднатися');
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it('пояснює, чому вхід не завершено', async () => {
    open('/login?google=email-taken');
    expect((await screen.findByRole('alert')).textContent).toContain('підключіть Google у профілі');
  });

  it.each(['unknown', 'constructor'])('ігнорує невідомий код %s', async (code) => {
    open(`/login?google=${code}`);
    await screen.findByLabelText('Пароль');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Google у профілі', () => {
  beforeEach(() => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
  });

  it('підключає Google', async () => {
    replies['GET /api/auth/google/link'] = {
      status: 200,
      body: { available: true, linked: false },
    };
    replies['POST /api/auth/google/link'] = { status: 200, body: { url: URL } };
    open('/profile');
    await userEvent.click(await screen.findByRole('button', { name: 'Підключити Google' }));
    expect(assign).toHaveBeenCalledExactlyOnceWith(URL);
  });

  it('показує підключений стан і причину невдачі', async () => {
    replies['/api/auth/google/link'] = { status: 200, body: { available: true, linked: true } };
    open('/profile?google=account-taken');
    expect(await screen.findByText(/^Підключено/)).toBeDefined();
    expect(screen.getByRole('alert').textContent).toContain('інший користувач');
    expect(screen.queryByRole('button', { name: 'Підключити Google' })).toBeNull();
  });

  it('приховує розділ, якщо вхід не налаштовано або стан невідомий', async () => {
    replies['/api/auth/google/link'] = errorReply(500, 'INTERNAL_ERROR', 'Помилка');
    open('/profile');
    expect(await screen.findByText(USER.email)).toBeDefined();
    expect(screen.queryByText('Вхід через Google')).toBeNull();
  });
});

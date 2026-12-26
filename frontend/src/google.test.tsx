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
  fetchMock.mock.calls.find(([input, init]) => input === path && init?.body)?.[1]?.body as string | undefined;

describe('вхід через Google', () => {
  it('переходить на Google і пам’ятає сторінку, яку хотів відкрити гість', async () => {
    replies['/api/auth/google'] = available;
    replies['/api/auth/google/login'] = { status: 200, body: { url: URL } };
    open('/goal/start-check?a=1#b');
    await userEvent.click(await screen.findByRole('button', { name: 'Увійти через Google' }));
    expect(JSON.parse(bodyOf('/api/auth/google/login')!)).toEqual({ from: '/goal/start-check?a=1#b' });
    expect(assign).toHaveBeenCalledExactlyOnceWith(URL);
  });

  it('на сторінці реєстрації починає реєстрацію', async () => {
    replies['/api/auth/google'] = available;
    replies['/api/auth/google/register'] = { status: 200, body: { url: URL } };
    open('/register');
    await userEvent.click(await screen.findByRole('button', { name: 'Зареєструватися через Google' }));
    expect(JSON.parse(bodyOf('/api/auth/google/register')!)).toEqual({ from: '/goal' });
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
    expect(screen.getByLabelText('Пароль')).toBeDefined();
  });

  it.each(['unknown', 'constructor'])('ігнорує невідомий код %s', async (code) => {
    open(`/login?google=${code}`);
    await screen.findByLabelText('Пароль');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('підтвердження створення акаунта', () => {
  const SIGNUP = 'GET /api/auth/google/signup';
  beforeEach(() => {
    replies[SIGNUP] = {
      status: 200,
      body: { signup: { email: 'new@example.com', from: '/goal/start-check' } },
    };
  });
  const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));

  it('показує пошту Google і створює акаунт лише після згоди', async () => {
    replies['POST /api/auth/google/signup'] = { status: 201, body: { from: '/goal/start-check' } };
    open('/login?google=confirm');
    expect(await screen.findByText('new@example.com')).toBeDefined();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST' && init.body)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
    await click('Створити акаунт');
    expect(assign).toHaveBeenCalledExactlyOnceWith('/goal/start-check');
  });

  it('дозволяє вибрати інший Google-акаунт', async () => {
    replies['/api/auth/google/login'] = { status: 200, body: { url: URL } };
    open('/login?google=confirm');
    await click('Вибрати інший Google-акаунт');
    expect(JSON.parse(bodyOf('/api/auth/google/login')!)).toEqual({ from: '/goal/start-check' });
    expect(assign).toHaveBeenCalledExactlyOnceWith(URL);
  });

  it('скасування повертає до форми входу', async () => {
    replies['/api/auth/google/signup/cancel'] = { status: 204 };
    const router = open('/login?google=confirm');
    await click('Скасувати');
    expect(await screen.findByLabelText('Пароль')).toBeDefined();
    expect(router.state.location.search).toBe('');
    expect(router.state.location.state).toEqual({
      from: { pathname: '/goal/start-check', search: '', hash: '' },
    });
  });

  it('пояснює помилку створення', async () => {
    replies['POST /api/auth/google/signup'] = errorReply(409, 'EMAIL_TAKEN', 'Пошту зайнято');
    open('/login?google=confirm');
    await click('Створити акаунт');
    expect((await screen.findByRole('alert')).textContent).toContain('Пошту зайнято');
    expect(assign).not.toHaveBeenCalled();
  });

  it('після завершення строку пропонує увійти знову', async () => {
    replies[SIGNUP] = { status: 200, body: { signup: null } };
    open('/login?google=confirm');
    expect((await screen.findByRole('alert')).textContent).toContain('Час на підтвердження минув');
    expect(screen.getByLabelText('Пароль')).toBeDefined();
  });
});

describe('Google у профілі', () => {
  const UNLINKED = { available: true, linked: false, email: null, hasPassword: true };
  const LINKED = { ...UNLINKED, linked: true, email: 'google@example.com' };
  const LINK = 'GET /api/auth/google/link';
  beforeEach(() => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
  });
  const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));

  it('підключає Google після підтвердження паролем', async () => {
    replies[LINK] = { status: 200, body: UNLINKED };
    replies['POST /api/auth/google/link'] = errorReply(403, 'INVALID_PASSWORD', 'Неправильний пароль');
    open('/profile');
    await click('Підключити Google');
    await click('Продовжити з Google');
    expect(screen.getByText('Введіть пароль')).toBeDefined();
    await userEvent.type(screen.getByLabelText('Пароль'), 'secret');
    await click('Продовжити з Google');
    expect(await screen.findByText('Неправильний пароль')).toBeDefined();
    expect(assign).not.toHaveBeenCalled();

    replies['POST /api/auth/google/link'] = { status: 200, body: { url: URL } };
    await click('Продовжити з Google');
    expect(JSON.parse(bodyOf('/api/auth/google/link')!)).toEqual({ password: 'secret' });
    expect(assign).toHaveBeenCalledExactlyOnceWith(URL);
  });

  it('розмежовує основну пошту й пошту Google та показує причину невдачі', async () => {
    replies[LINK] = { status: 200, body: LINKED };
    open('/profile?google=account-taken');
    expect(await screen.findByText(LINKED.email)).toBeDefined();
    expect(screen.getByText('Основна пошта').nextSibling?.textContent).toBe(USER.email);
    expect(screen.getByText('Пошта Google').nextSibling?.textContent).toBe(LINKED.email);
    expect(screen.getByRole('alert').textContent).toContain('інший користувач');
    expect(screen.queryByRole('button', { name: 'Підключити Google' })).toBeNull();
  });

  it('від’єднує Google після підтвердження паролем і оновлює стан', async () => {
    replies[LINK] = { status: 200, body: LINKED };
    replies['/api/auth/google/unlink'] = { status: 204 };
    const avatarUrl = 'https://example.com/photo.jpg';
    replies['/api/auth/me'] = { status: 200, body: { user: { ...USER, avatarUrl } } };
    const router = open('/profile?google=linked');
    await click('Від’єднати Google');
    const accountButton = screen.getByRole('button', { name: /^Меню акаунта/ });
    expect(accountButton.querySelector('img')).not.toBeNull();
    await userEvent.type(screen.getByLabelText('Пароль'), 'secret');
    replies[LINK] = { status: 200, body: UNLINKED };
    await click('Від’єднати');
    expect(await screen.findByRole('button', { name: 'Підключити Google' })).toBeDefined();
    expect(JSON.parse(bodyOf('/api/auth/google/unlink')!)).toEqual({ password: 'secret' });
    expect(router.state.location.search).toBe('');
    expect(accountButton.querySelector('img')).toBeNull();
  });

  it('не пропонує від’єднати єдиний спосіб входу', async () => {
    replies[LINK] = { status: 200, body: { ...LINKED, hasPassword: false } };
    open('/profile');
    expect(await screen.findByText(/єдиний спосіб входу/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Від’єднати/ })).toBeNull();
  });

  it('приховує розділ, якщо вхід не налаштовано або стан невідомий', async () => {
    replies['/api/auth/google/link'] = errorReply(500, 'INTERNAL_ERROR', 'Помилка');
    open('/profile');
    expect(await screen.findByText(USER.email, { selector: 'dd' })).toBeDefined();
    expect(screen.queryByText('Вхід через Google')).toBeNull();
  });
});

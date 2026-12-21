import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, GUEST, open, setupApi, type Reply } from './testing';

const USER = { id: 1, email: 'user@example.com', role: 'USER' };
const PASSWORD = 'test-password-1';

const { fetchMock, replies } = setupApi();

async function submitForm(email: string, password: string, button: string) {
  const main = within(screen.getByRole('main'));
  const emailInput = await main.findByLabelText('Електронна пошта');
  if (email) await userEvent.type(emailInput, email);
  if (password) await userEvent.type(main.getByLabelText('Пароль'), password);
  await userEvent.click(main.getByRole('button', { name: button }));
}

/** POST-запити, крім фонового оновлення входу. */
const postCalls = () =>
  fetchMock.mock.calls.filter(
    ([path, init]) => init?.method === 'POST' && path !== '/api/auth/refresh',
  );

describe('маршрути й сесія', () => {
  it('гість бачить головну з посиланнями на вхід і реєстрацію', async () => {
    open('/');
    const header = within(screen.getByRole('banner'));
    expect((await header.findAllByRole('link', { name: 'Увійти' })).length).toBeGreaterThan(0);
    expect(header.queryByRole('link', { name: 'Профіль' })).toBeNull();
  });

  it('після входу повертає гостя на захищену сторінку', async () => {
    replies['/api/auth/login'] = { status: 200, body: { user: USER } };
    const router = open('/profile?tab=1');

    await screen.findByRole('heading', { name: 'Вхід' });
    expect(router.state.location.pathname).toBe('/login');
    await submitForm(USER.email, PASSWORD, 'Увійти');

    expect(await screen.findByRole('heading', { name: 'Профіль' })).toBeDefined();
    expect(router.state.location.search).toBe('?tab=1');
    expect(screen.getByText(USER.email, { selector: 'dd' })).toBeDefined();
  });

  it('відновлює сесію після перезавантаження, не показуючи форму входу', async () => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    const router = open('/profile');
    expect(screen.getByRole('status')).toBeDefined();
    expect(await screen.findByText(USER.email, { selector: 'dd' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/profile');
  });

  it('недоступний сервер не вважає виходом і дозволяє повторити', async () => {
    replies['/api/auth/me'] = 'offline';
    const router = open('/profile');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(router.state.location.pathname).toBe('/profile');

    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    await userEvent.click(retry);
    expect(await screen.findByText(USER.email, { selector: 'dd' })).toBeDefined();
  });

  it('якщо сесія завершилася деінде, веде на вхід і повертає назад', async () => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    replies['/api/career/skill-gap'] = GUEST;
    replies['/api/auth/login'] = { status: 200, body: { user: USER } };
    const router = open('/profile');
    await screen.findByText(USER.email, { selector: 'dd' });
    await router.navigate('/goal/skill-gap');
    expect(await screen.findByRole('heading', { name: 'Вхід' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/login');

    replies['/api/career/skill-gap'] = { status: 200, body: { skillGap: null } };
    await submitForm(USER.email, PASSWORD, 'Увійти');
    await waitFor(() => expect(router.state.location.pathname).toBe('/goal/skill-gap'));
  });

  it('користувача не пускає на сторінку входу', async () => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    const router = open('/login');
    await screen.findByRole('heading', { name: 'Огляд розвитку' });
    expect(router.state.location.pathname).toBe('/goal');
  });

  it('показує сторінку «не знайдено» для невідомої адреси', async () => {
    open('/unknown');
    expect(await screen.findByRole('heading', { name: 'Сторінку не знайдено' })).toBeDefined();
  });
});

describe('кілька вкладок', () => {
  const OTHER = { ...USER, id: USER.id + 1, email: 'other@example.com' };
  const goalCalls = () =>
    fetchMock.mock.calls.filter(([path]) => String(path) === '/api/career/goal').length;

  beforeEach(() => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    replies['/api/career/goal'] = { status: 200, body: { goal: null } };
  });

  it('після повернення показує акаунт, під яким увійшли деінде', async () => {
    open('/profile');
    await screen.findByText(USER.email, { selector: 'dd' });
    replies['/api/auth/me'] = { status: 200, body: { user: OTHER } };
    fireEvent.focus(window);
    expect(await screen.findByText(OTHER.email, { selector: 'dd' })).toBeDefined();
    expect(screen.queryByText(USER.email, { selector: 'dd' })).toBeNull();
  });

  it('перечитує дані лише для іншого користувача', async () => {
    open('/goal');
    await waitFor(() => expect(goalCalls()).toBe(1));
    const meCalls = () =>
      fetchMock.mock.calls.filter(([path]) => String(path) === '/api/auth/me').length;

    fireEvent.focus(window);
    await waitFor(() => expect(meCalls()).toBe(2));
    expect(goalCalls()).toBe(1);

    replies['/api/auth/me'] = { status: 200, body: { user: OTHER } };
    fireEvent.focus(window);
    await waitFor(() => expect(goalCalls()).toBe(2));
  });

  it('після виходу деінде веде на вхід, а без зв’язку нічого не змінює', async () => {
    const router = open('/profile');
    await screen.findByText(USER.email, { selector: 'dd' });
    replies['/api/auth/me'] = 'offline';
    fireEvent.focus(window);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText(USER.email, { selector: 'dd' })).toBeDefined();

    replies['/api/auth/me'] = GUEST;
    fireEvent.focus(window);
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });
});

describe('мобільне меню', () => {
  it('лишається закритим після переходу й повернення назад', async () => {
    const router = open('/');
    await userEvent.click(screen.getByRole('button', { name: 'Відкрити меню' }));
    await act(() => router.navigate('/analytics'));
    expect(screen.getByRole('button', { name: 'Відкрити меню' })).toBeDefined();
    await act(() => router.navigate(-1));
    expect(
      screen.getByRole('button', { name: 'Відкрити меню' }).getAttribute('aria-expanded'),
    ).toBe('false');
  });
});

describe('вихід', () => {
  beforeEach(() => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
  });
  const clickLogout = async () => {
    await userEvent.click(await screen.findByRole('button', { name: /^Меню акаунта/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
  };

  it('завершує сесію та повертає на головну', async () => {
    replies['/api/auth/logout'] = { status: 204 };
    const router = open('/profile');
    await clickLogout();
    expect((await screen.findAllByRole('link', { name: 'Увійти' })).length).toBeGreaterThan(0);
    expect(router.state.location.pathname).toBe('/');
  });

  it('у разі помилки лишає користувача в системі', async () => {
    replies['/api/auth/logout'] = 'offline';
    open('/profile');
    await clickLogout();
    expect((await screen.findByRole('alert')).textContent).toContain('Не вдалося вийти');
    expect(screen.getByText(USER.email, { selector: 'dd' })).toBeDefined();
  });
});

describe('форми', () => {
  it.each([
    ['/register', 'Створіть пароль', true],
    ['/login', 'Введіть пароль', false],
  ])('показує підказки полів: %s', async (path, placeholder, hasHint) => {
    open(path);
    const email = await screen.findByLabelText<HTMLInputElement>('Електронна пошта');
    expect(email.placeholder).toBe('name@example.com');
    expect(screen.getByLabelText<HTMLInputElement>('Пароль').placeholder).toBe(placeholder);
    expect(screen.queryByText('Щонайменше 8 символів') !== null).toBe(hasHint);
  });

  it('реєструє й одразу відкриває вибір цілі', async () => {
    replies['/api/auth/register'] = { status: 201, body: { user: USER } };
    open('/register');
    await submitForm(` ${USER.email} `, PASSWORD, 'Зареєструватися');
    expect(await screen.findByRole('heading', { name: 'Огляд розвитку' })).toBeDefined();
    expect(postCalls()[0]![1]!.body).toBe(
      JSON.stringify({ email: USER.email, password: PASSWORD }),
    );
  });

  it('не надсилає некоректні дані й переводить фокус на перше поле з помилкою', async () => {
    open('/register');
    await submitForm(USER.email, 'short', 'Зареєструватися');
    const password = screen.getByLabelText('Пароль');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(password);
    expect(screen.getByText('Пароль має містити щонайменше 8 символів')).toBeDefined();

    await userEvent.clear(screen.getByLabelText('Електронна пошта'));
    await userEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));
    expect(screen.getByText('Введіть електронну пошту')).toBeDefined();
    expect(postCalls()).toHaveLength(0);
  });

  it('показує зайнятий email біля поля', async () => {
    replies['/api/auth/register'] = errorReply(409, 'EMAIL_TAKEN', 'Цю електронну пошту вже зареєстровано');
    open('/register');
    await submitForm(USER.email, PASSWORD, 'Зареєструватися');
    await screen.findByText('Цю електронну пошту вже зареєстровано');
    expect(screen.getByLabelText('Електронна пошта').getAttribute('aria-invalid')).toBe('true');
  });

  it('показує помилки валідації сервера біля полів', async () => {
    replies['/api/auth/register'] = errorReply(400, 'VALIDATION_ERROR', 'Некоректні дані', [
      { path: 'email', message: 'Неправильна адреса електронної пошти' },
    ]);
    open('/register');
    await submitForm(USER.email, PASSWORD, 'Зареєструватися');
    expect(await screen.findByText('Неправильна адреса електронної пошти')).toBeDefined();
  });

  it.each<[string, Reply, string]>([
    [
      'неправильний пароль',
      errorReply(401, 'INVALID_CREDENTIALS', 'Неправильна електронна пошта або пароль'),
      'Неправильна електронна пошта або пароль',
    ],
    ['відповідь проксі без JSON', { status: 500 }, 'Сервер тимчасово недоступний'],
    ['відсутність з’єднання', 'offline', 'Не вдалося з’єднатися'],
  ])('показує загальну помилку входу: %s', async (_name, reply, message) => {
    replies['/api/auth/login'] = reply;
    open('/login');
    await submitForm(USER.email, PASSWORD, 'Увійти');
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(screen.getByLabelText<HTMLInputElement>('Електронна пошта').value).toBe(USER.email);
  });
});

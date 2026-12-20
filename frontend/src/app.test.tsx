import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, GUEST, open, setupApi, type Reply } from './testing';

const USER = { id: 1, email: 'user@example.com', role: 'USER' };
const PASSWORD = 'test-password-1';

const { fetchMock, replies } = setupApi();

async function submitForm(email: string, password: string, button: string) {
  const main = within(screen.getByRole('main'));
  const emailInput = await main.findByLabelText('Email');
  if (email) await userEvent.type(emailInput, email);
  if (password) await userEvent.type(main.getByLabelText('Пароль'), password);
  await userEvent.click(main.getByRole('button', { name: button }));
}

const postCalls = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');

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
    expect(screen.getByText(USER.email)).toBeDefined();
  });

  it('відновлює сесію після перезавантаження, не показуючи форму входу', async () => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    const router = open('/profile');
    expect(screen.getByRole('status')).toBeDefined();
    expect(await screen.findByText(USER.email)).toBeDefined();
    expect(router.state.location.pathname).toBe('/profile');
  });

  it('недоступний сервер не вважає виходом і дозволяє повторити', async () => {
    replies['/api/auth/me'] = 'offline';
    const router = open('/profile');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(router.state.location.pathname).toBe('/profile');

    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    await userEvent.click(retry);
    expect(await screen.findByText(USER.email)).toBeDefined();
  });

  it('якщо сесія завершилася деінде, веде на вхід і повертає назад', async () => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
    replies['/api/career/skill-gap'] = GUEST;
    replies['/api/auth/login'] = { status: 200, body: { user: USER } };
    const router = open('/profile');
    await screen.findByText(USER.email);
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
    await screen.findByRole('heading', { name: 'Профіль' });
    expect(router.state.location.pathname).toBe('/profile');
  });

  it('показує сторінку «не знайдено» для невідомої адреси', async () => {
    open('/unknown');
    expect(await screen.findByRole('heading', { name: 'Сторінку не знайдено' })).toBeDefined();
  });
});

describe('вихід', () => {
  beforeEach(() => {
    replies['/api/auth/me'] = { status: 200, body: { user: USER } };
  });
  const clickLogout = async () => {
    const [button] = await screen.findAllByRole('button', { name: 'Вийти' });
    await userEvent.click(button!);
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
    expect(screen.getByText(USER.email)).toBeDefined();
  });
});

describe('форми', () => {
  it('реєструє й одразу відкриває профіль', async () => {
    replies['/api/auth/register'] = { status: 201, body: { user: USER } };
    open('/register');
    await submitForm(` ${USER.email} `, PASSWORD, 'Зареєструватися');
    expect(await screen.findByRole('heading', { name: 'Профіль' })).toBeDefined();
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

    await userEvent.clear(screen.getByLabelText('Email'));
    await userEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));
    expect(screen.getByText('Введіть email')).toBeDefined();
    expect(postCalls()).toHaveLength(0);
  });

  it('показує зайнятий email біля поля', async () => {
    replies['/api/auth/register'] = errorReply(409, 'EMAIL_TAKEN', 'Цей email уже зареєстровано');
    open('/register');
    await submitForm(USER.email, PASSWORD, 'Зареєструватися');
    await screen.findByText('Цей email уже зареєстровано');
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
  });

  it('показує помилки валідації сервера біля полів', async () => {
    replies['/api/auth/register'] = errorReply(400, 'VALIDATION_ERROR', 'Некоректні дані', [
      { path: 'email', message: 'Неправильний email' },
    ]);
    open('/register');
    await submitForm(USER.email, PASSWORD, 'Зареєструватися');
    expect(await screen.findByText('Неправильний email')).toBeDefined();
  });

  it.each<[string, Reply, string]>([
    [
      'неправильний пароль',
      errorReply(401, 'INVALID_CREDENTIALS', 'Неправильний email або пароль'),
      'Неправильний email або пароль',
    ],
    ['відповідь проксі без JSON', { status: 500 }, 'Сервер тимчасово недоступний'],
    ['відсутність з’єднання', 'offline', 'Не вдалося з’єднатися'],
  ])('показує загальну помилку входу: %s', async (_name, reply, message) => {
    replies['/api/auth/login'] = reply;
    open('/login');
    await submitForm(USER.email, PASSWORD, 'Увійти');
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe(USER.email);
  });
});

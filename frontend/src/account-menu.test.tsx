import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { Avatar } from './components/Avatar';
import { open, setupApi } from './testing';

const { replies } = setupApi();
const USER = { id: 1, email: 'user@example.com', role: 'USER' };
const PHOTO = 'https://example.com/photo.jpg';

const signIn = (user: object = {}) => {
  replies['/api/auth/me'] = { status: 200, body: { user: { ...USER, ...user } } };
};
const menuButton = () => screen.findByRole('button', { name: `Меню акаунта: ${USER.email}` });
const menu = () => screen.queryByRole('navigation', { name: 'Меню акаунта' });
async function openMenu(path = '/analytics') {
  const router = open(path);
  const button = await menuButton();
  await userEvent.click(button);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  return { router, button };
}

beforeEach(() => signIn());

describe('меню акаунта', () => {
  it('показує пошту й пункти меню, а без імені не лишає порожнього рядка', async () => {
    await openMenu();
    const links = within(menu()!).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Профіль', '/profile'],
      ['Професійна ціль', '/goal'],
    ]);
    expect(screen.getByRole('button', { name: 'Вийти' })).toBeDefined();
    const [email, ...rest] = [...menu()!.previousElementSibling!.querySelectorAll('p')];
    expect(email!.textContent).toBe(USER.email);
    expect(rest).toHaveLength(0);
  });

  it('показує ім’я над поштою, якщо воно є', async () => {
    signIn({ name: 'Ігор Палига' });
    const { button } = await openMenu();
    const lines = [...menu()!.previousElementSibling!.querySelectorAll('p')];
    expect(lines.map((line) => line.textContent)).toEqual(['Ігор Палига', USER.email]);
    expect(button.textContent).not.toContain('Ігор');
  });

  it('закривається після переходу', async () => {
    const { router } = await openMenu();
    await userEvent.click(screen.getByRole('link', { name: 'Профіль' }));
    expect(router.state.location.pathname).toBe('/profile');
    expect(menu()).toBeNull();
  });

  it('закривається за Escape і повертає фокус на кнопку', async () => {
    const { button } = await openMenu();
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('закривається від натискання поза ним і коли фокус пішов далі', async () => {
    const { button } = await openMenu();
    await userEvent.click(screen.getByRole('main'));
    expect(menu()).toBeNull();

    await userEvent.click(button);
    act(() => screen.getByRole('button', { name: 'Вийти' }).focus());
    await userEvent.tab();
    expect(menu()).toBeNull();
  });

  it('не відкрите одночасно з меню навігації', async () => {
    await openMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Відкрити меню' }));
    expect(menu()).toBeNull();
    await userEvent.click(await menuButton());
    expect(screen.getByRole('button', { name: 'Відкрити меню' })).toBeDefined();
    expect(menu()).not.toBeNull();
  });

  it('поки сервер недоступний, не показує кнопок гостя', async () => {
    replies['/api/auth/me'] = 'offline';
    open('/profile');
    await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(screen.queryByRole('link', { name: 'Увійти' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Зареєструватися' })).toBeNull();
  });
});

describe('аватар', () => {
  it('без фото показує літеру, а колір залежить від ID, а не від пошти', () => {
    const avatar = (id: number, email: string) => {
      const { container } = render(
        <Avatar user={{ id, email, role: 'USER', name: null, avatarUrl: null }} className="size-9" />,
      );
      return container.firstElementChild!;
    };
    const first = avatar(1, 'user@example.com');
    expect(first.textContent).toBe('U');
    expect(avatar(1, 'other@example.com').className).toBe(first.className);
    expect(avatar(2, 'user@example.com').className).not.toBe(first.className);
  });

  it('якщо фото не завантажилося, показує літеру', async () => {
    signIn({ avatarUrl: PHOTO });
    open('/analytics');
    const button = await menuButton();
    const photo = button.querySelector('img')!;
    expect(photo.src).toBe(PHOTO);
    fireEvent.error(photo);
    expect(button.querySelector('img')).toBeNull();
    expect(button.firstElementChild!.textContent).toBe('U');
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, GUEST, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const ok = (body: unknown) => ({ status: 200, body });
const PROFILES = '/api/admin/profiles';
const PUBLISH = 'POST /api/admin/profiles/publish';
const CONTENT = 'POST /api/admin/import/content';

const signIn = (role: 'USER' | 'ADMIN') => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'admin@example.com', role } });
};
const profile = (changes: object = {}) => ({
  profession: { key: 'frontend', name: 'Frontend' },
  level: 'TRAINEE',
  status: 'DRAFT',
  publishedAt: null,
  sampleSize: 102,
  issues: [],
  ...changes,
});
const list = (...profiles: object[]) => ok({ profiles, minSampleSize: 30 });
const published = { status: 'PUBLISHED', publishedAt: '2026-12-20T10:00:00.000Z' };

const jsonFile = (name = 'content.json') => new File(['{}'], name, { type: 'application/json' });
const contentForm = async () => {
  const input = await screen.findByLabelText<HTMLInputElement>('Каталог і навчальний контент');
  return { input, submit: within(input.closest('form')!).getByRole('button') };
};
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');

beforeEach(() => {
  signIn('ADMIN');
  replies[PROFILES] = list(profile());
});

describe('доступ до адміністрування', () => {
  it('USER не бачить ні сторінки, ні пункту меню', async () => {
    signIn('USER');
    open('/admin');
    expect(await screen.findByRole('heading', { name: 'Недостатньо прав' })).toBeDefined();
    expect(document.title).toBe('Недостатньо прав — Skill-Gap');
    await userEvent.click(screen.getByRole('button', { name: /^Меню акаунта/ }));
    expect(screen.getByRole('link', { name: 'Профіль' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Панель адміністратора' })).toBeNull();
    expect(fetchMock.mock.calls.some(([path]) => path === PROFILES)).toBe(false);
  });

  it('гостя веде на вхід', async () => {
    replies['/api/auth/me'] = GUEST;
    const router = open('/admin');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });

  it('адміністратор має пункт меню', async () => {
    const router = open('/');
    await userEvent.click(await screen.findByRole('button', { name: /^Меню акаунта/ }));
    await userEvent.click(screen.getByRole('link', { name: 'Панель адміністратора' }));
    expect(router.state.location.pathname).toBe('/admin');
  });
});

describe('імпорт', () => {
  it('надсилає файл, показує звіт і перечитує профілі', async () => {
    replies[PROFILES] = list();
    replies[CONTENT] = ok({
      result: {
        questions: { created: 3, updated: 2, unchanged: 1 },
        topics: { created: 0, updated: 0, unchanged: 4 },
        materials: { created: 0, updated: 0, unchanged: 0 },
      },
    });
    open('/admin');
    expect(await screen.findByText('Профілів ще немає')).toBeDefined();

    const { input, submit } = await contentForm();
    const file = jsonFile();
    await userEvent.upload(input, file);
    replies[PROFILES] = list(profile());
    await userEvent.click(submit);

    expect(await screen.findByText('Імпорт завершено: content.json')).toBeDefined();
    expect(screen.getByRole('row', { name: 'Питання 3 2 1' })).toBeDefined();
    expect(screen.getByRole('row', { name: 'Теми 0 0 4' })).toBeDefined();
    expect(screen.queryByRole('row', { name: /^Матеріали/ })).toBeNull();
    expect(posts()[0]?.[1]?.body).toBe(file);
    expect(await screen.findByRole('heading', { name: 'Frontend Trainee' })).toBeDefined();
  });

  it('повідомляє, що файл нічого не змінив', async () => {
    replies[CONTENT] = ok({ result: { questions: { created: 0, updated: 0, unchanged: 7 } } });
    open('/admin');
    const { input, submit } = await contentForm();
    await userEvent.upload(input, jsonFile());
    await userEvent.click(submit);
    expect(await screen.findByText('Змін не виявлено: content.json')).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('показує всі місця помилок і просить вибрати файл знову', async () => {
    replies[CONTENT] = errorReply(422, 'IMPORT_REJECTED', 'Пакет імпорту відхилено', [
      { path: 'topics[0].skill', message: 'Невідома навичка: x' },
      { path: '', message: 'Інша помилка' },
    ]);
    open('/admin');
    const { input, submit } = await contentForm();
    await userEvent.upload(input, jsonFile());
    await userEvent.click(submit);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Жодних даних не змінено');
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['topics[0].skill: Невідома навичка: x', 'Інша помилка']);
    expect(input.value).toBe('');
  });

  it('обмежує довгий список помилок', async () => {
    const issues = Array.from({ length: 60 }, (_, i) => ({
      path: `topics[${i}]`,
      message: 'Хиба',
    }));
    replies[CONTENT] = errorReply(422, 'IMPORT_REJECTED', 'Пакет імпорту відхилено', issues);
    open('/admin');
    const { input, submit } = await contentForm();
    await userEvent.upload(input, jsonFile());
    await userEvent.click(submit);
    expect(await screen.findByText('Показано перші 50 з 60.')).toBeDefined();
    expect(within(screen.getByRole('alert')).getAllByRole('listitem')).toHaveLength(50);
  });

  it('не надсилає відсутній, чужий чи завеликий файл', async () => {
    open('/admin');
    const { input, submit } = await contentForm();
    await userEvent.click(submit);
    expect((await screen.findByRole('alert')).textContent).toBe('Виберіть файл JSON.');

    const user = userEvent.setup({ applyAccept: false });
    await user.upload(input, jsonFile('content.txt'));
    await user.click(submit);
    expect((await screen.findByRole('alert')).textContent).toMatch('.json');

    const large = jsonFile();
    Object.defineProperty(large, 'size', { value: 10 * 1024 * 1024 + 1 });
    await user.upload(input, large);
    await user.click(submit);
    expect((await screen.findByRole('alert')).textContent).toMatch('завеликий');
    expect(posts()).toHaveLength(0);
  });
});

describe('профілі', () => {
  it('показує стани й причини, публікувати дозволяє лише готову чернетку', async () => {
    replies[PROFILES] = list(
      profile({ issues: ['Немає вимог до навичок'] }),
      profile({ level: 'JUNIOR', ...published }),
      profile({ profession: { key: 'qa', name: 'QA' }, ...published, status: 'ARCHIVED' }),
    );
    open('/admin');
    expect(await screen.findByText('Немає вимог до навичок')).toBeDefined();
    for (const status of ['Чернетка', 'Опубліковано', 'В архіві']) {
      expect(screen.getByText(status)).toBeDefined();
    }
    expect(screen.getAllByText(/^Опубліковано 20 грудня 2026/)).toHaveLength(2);
    expect(screen.getAllByText('102 вакансії у вибірці')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /^Опублікувати/ })).toBeNull();
  });

  it('публікує лише після підтвердження', async () => {
    replies[PUBLISH] = list(profile(published));
    open('/admin');
    await userEvent.click(await screen.findByRole('button', { name: /^Опублікувати: Frontend/ }));
    expect(screen.getByText(/зафіксовано назавжди/).textContent).not.toMatch('менше 30');
    await userEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    const publish = screen.getByRole('button', { name: /^Опублікувати: Frontend/ });
    expect(document.activeElement).toBe(publish);
    expect(posts()).toHaveLength(0);

    await userEvent.click(publish);
    await userEvent.click(screen.getByRole('button', { name: 'Так, опублікувати' }));
    expect(await screen.findByText('Опубліковано')).toBeDefined();
    expect(JSON.parse(String(posts()[0]?.[1]?.body))).toEqual({
      profession: 'frontend',
      level: 'TRAINEE',
    });
  });

  it('попереджає про малу вибірку й показує відмову сервера', async () => {
    replies[PROFILES] = list(profile({ sampleSize: 5 }));
    replies[PUBLISH] = errorReply(409, 'PROFILE_NOT_READY', 'Профіль не опубліковано', [
      { path: '', message: 'Бракує питань' },
    ]);
    open('/admin');
    await userEvent.click(await screen.findByRole('button', { name: /^Опублікувати/ }));
    expect(screen.getByText(/менше 30 вакансій/)).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Так, опублікувати' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /не опубліковано.*Бракує питань/,
    );
  });

  it('після невдалого завантаження дає повторити спробу', async () => {
    replies[PROFILES] = 'offline';
    open('/admin');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[PROFILES] = list(profile());
    await userEvent.click(retry);
    expect(await screen.findByText('Чернетка')).toBeDefined();
  });
});

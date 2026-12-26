import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const START = '/api/diagnostics/start-check';
const PAGE = '/goal/start-check';
const ok = (body: unknown) => ({ status: 200, body });

const check = (id: number | null, changes: object = {}) =>
  ok({
    startCheck: {
      status: id === null ? 'COMPLETED' : 'ACTIVE',
      answeredCount: 0,
      maxQuestions: 16,
      canFinish: false,
      question: id && {
        id,
        topic: `Тема ${id}`,
        format: 'SINGLE',
        prompt: `Питання №${id}`,
        options: [
          { key: 'a', text: 'Перший' },
          { key: 'b', text: 'Другий' },
        ],
      },
      ...changes,
    },
  });
const posted = () =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([path, init]) => [String(path).slice(START.length), JSON.parse(String(init!.body))]);
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const topic = (key: string, gap: number | null) => ({ key, name: `Назва ${key}`, gap });

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  replies['/api/career/skill-gap'] = ok({
    skillGap: { topics: [topic('css', null), topic('git', null), topic('html', 0)] },
  });
  replies['/api/career/goal'] = ok({ goal: null });
  replies['/api/career/profiles'] = ok({ profiles: [] });
  replies[START] = check(1);
});

describe('стартова перевірка', () => {
  it('без цілі пропонує її обрати', async () => {
    replies['/api/career/skill-gap'] = ok({ skillGap: null });
    replies[START] = ok({ startCheck: null });
    open(PAGE);
    expect(await screen.findByRole('link', { name: 'Обрати ціль' })).toBeDefined();
  });

  it('починається з вибору вивчених тем, крім уже оцінених', async () => {
    replies[START] = ok({ startCheck: null });
    replies[`POST ${START}`] = check(1);
    open(PAGE);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Назва git' }));
    expect(screen.queryByRole('checkbox', { name: 'Назва html' })).toBeNull();
    await click('Почати перевірку');
    expect(await screen.findByText('Питання №1')).toBeDefined();
    expect(posted()).toEqual([['', { studied: ['git'] }]]);
  });

  it('коли всі теми вже оцінено, повертає до «Мій розвиток»', async () => {
    replies['/api/career/skill-gap'] = ok({ skillGap: { topics: [topic('html', 0)] } });
    replies[START] = ok({ startCheck: null });
    const router = open(PAGE);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/goal'));
    expect(posted()).toEqual([]);
  });

  it('проходить питання й відкриває «Мій розвиток»', async () => {
    replies[`${START}/answers`] = check(2, { answeredCount: 1 });
    const router = open(PAGE);
    expect(await screen.findByText('Питання 1, усього не більше 16')).toBeDefined();
    await userEvent.click(screen.getByRole('radio', { name: 'Другий' }));
    await click('Відповісти');

    const prompt = await screen.findByText('Питання №2');
    expect(document.activeElement?.contains(prompt)).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Другий' }).checked).toBe(false);
    expect(screen.getByRole('heading', { name: 'Тема 2' })).toBeDefined();
    replies[`${START}/answers`] = check(null);
    await click('Не знаю');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/goal'));
    expect(posted()).toEqual([
      ['/answers', { questionId: 1, selected: ['b'] }],
      ['/answers', { questionId: 2, selected: [] }],
    ]);
  });

  it('«Не вивчав» переходить до іншої теми', async () => {
    replies[`${START}/skip`] = check(2);
    open(PAGE);
    await click('Пропустити тему: не вивчав');
    expect(await screen.findByText('Питання №2')).toBeDefined();
    expect(posted()).toEqual([['/skip', { questionId: 1 }]]);
  });

  it('дає завершити раніше, щойно є з чого скласти карту', async () => {
    const router = open(PAGE);
    await screen.findByText('Питання №1');
    expect(screen.queryByRole('button', { name: /Завершити/ })).toBeNull();

    replies[`${START}/skip`] = check(2, { canFinish: true });
    replies[`${START}/finish`] = check(null);
    await click('Пропустити тему: не вивчав');
    await click('Завершити й показати карту');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/goal'));
  });

  it('завершену перевірку вдруге не відкриває', async () => {
    replies[START] = check(null);
    const router = open(PAGE);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/goal'));
  });

  it('після помилки лишає вибрану відповідь, а застаріле питання перечитує', async () => {
    replies[`${START}/answers`] = 'offline';
    open(PAGE);
    await userEvent.click(await screen.findByRole('radio', { name: 'Перший' }));
    await click('Відповісти');
    expect((await screen.findByRole('alert')).textContent).toContain('Не вдалося з’єднатися');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Перший' }).checked).toBe(true);

    replies[`${START}/answers`] = errorReply(409, 'QUESTION_CHANGED', 'Вже надано');
    replies[START] = check(3, { answeredCount: 2 });
    await click('Відповісти');
    expect(await screen.findByText('Питання №3')).toBeDefined();
  });

  it('після помилки завантаження дає повторити', async () => {
    replies[START] = 'offline';
    open(PAGE);
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[START] = check(1);
    await userEvent.click(retry);
    expect(await screen.findByText('Питання №1')).toBeDefined();
  });
});

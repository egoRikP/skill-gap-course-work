import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const PATH = '/api/career/roadmap/topics/html-basics';
const ok = (body: unknown) => ({ status: 200, body });

const BODY = [
  'Вступ про `<div>`.',
  '## Форми',
  '- Перший `label`\n- Другий',
  '1. Крок один\n2. Крок два',
  '```html\n<p>\n\n</p>\n```',
  '<img src=x onerror=alert(1)>',
].join('\n\n');
const topic = (changes: object = {}) =>
  ok({
    topic: {
      key: 'html-basics',
      name: 'Основи HTML',
      skill: 'HTML',
      step: { type: 'LEARNING', status: 'PENDING' },
      requiredLevel: 4,
      confirmedLevel: 1,
      materials: [
        { key: 'a', type: 'ARTICLE', title: 'Стаття', body: BODY, url: 'https://example.com/a' },
        { key: 'l', type: 'LINK', title: 'Довідник', body: null, url: 'https://example.org/l' },
      ],
      ...changes,
    },
  });

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  replies[PATH] = topic();
});

describe('сторінка теми', () => {
  it('показує рівні, статтю та зовнішні посилання', async () => {
    open('/goal/topics/html-basics');
    await screen.findByRole('heading', { level: 1, name: 'Основи HTML' });
    expect(screen.getByText(/Потрібен 4/)).toBeDefined();
    // Практика доступна і на початку, і після матеріалів.
    const practice = screen.getAllByRole('link', { name: 'Практика' });
    expect(practice.map((link) => link.getAttribute('href'))).toEqual([
      '/goal/topics/html-basics/practice',
      '/goal/topics/html-basics/practice',
    ]);

    const article = screen.getByRole('region', { name: 'Стаття' });
    expect(within(article).getByRole('heading', { level: 3, name: 'Форми' })).toBeDefined();
    const [bullets, numbers] = within(article).getAllByRole('list');
    expect(
      within(bullets!)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Перший label', 'Другий']);
    expect(numbers!.tagName).toBe('OL');
    expect(article.querySelector('pre')!.textContent).toBe('<p>\n\n</p>');

    const link = screen.getByRole('link', { name: /^Довідник/ });
    expect(link.getAttribute('href')).toBe('https://example.org/l');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('не виконує HTML зі статті', async () => {
    open('/goal/topics/html-basics');
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeDefined();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('запускає повторну перевірку теми', async () => {
    replies['POST /api/diagnostics/attempts'] = ok({ attempt: {} });
    const router = open('/goal/topics/html-basics');
    await userEvent.click(await screen.findByRole('button', { name: 'Перевірити знання знову' }));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    expect(router.state.location.state).toEqual({ from: '/goal/topics/html-basics' });
    const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!;
    expect(init!.body).toBe(JSON.stringify({ topic: 'html-basics' }));
  });

  it('повідомляє, що матеріалів немає', async () => {
    replies[PATH] = topic({ materials: [] });
    open('/goal/topics/html-basics');
    expect(await screen.findByRole('heading', { name: 'Матеріалів поки немає' })).toBeDefined();
  });

  it('тема поза картою недоступна', async () => {
    replies[PATH] = ok({ topic: null });
    open('/goal/topics/html-basics');
    await screen.findByRole('heading', { name: 'Теми немає у вашій дорожній карті' });
    expect(screen.getByRole('link', { name: 'До мого розвитку' })).toBeDefined();
  });

  it('після помилки дає повторити', async () => {
    replies[PATH] = errorReply(500, 'INTERNAL_ERROR', 'Помилка');
    open('/goal/topics/html-basics');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[PATH] = topic();
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Основи HTML' })).toBeDefined();
  });
});

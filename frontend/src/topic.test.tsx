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
      step: { type: 'LEARNING', status: 'PENDING', signal: null, deferredBy: null },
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
    // Практика йде після матеріалу, а перевірити знання можна і до, і після нього.
    const practice = screen.getByRole('link', { name: 'Практика' });
    expect(practice.getAttribute('href')).toBe('/goal/topics/html-basics/practice');
    const after = screen.getByRole('region', { name: 'Опрацювали матеріал?' });
    expect(after.contains(practice)).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Перевірити знання знову' })).toHaveLength(2);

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
    const level = within(await screen.findByRole('region', { name: 'Рівень знань' }));
    await userEvent.click(level.getByRole('button', { name: 'Перевірити знання знову' }));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    expect(router.state.location.state).toEqual({ from: '/goal/topics/html-basics' });
    const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!;
    expect(init!.body).toBe(JSON.stringify({ topic: 'html-basics' }));
  });

  it.each([
    [{ type: 'LEARNING', signal: 'NOT_STUDIED' }, 'Почніть із матеріалу нижче.', 'Перевірити знання'],
    [{ type: 'LEARNING', signal: 'WEAK' }, /0 правильних відповідей із 2\. Почніть/, 'Перевірити знання'],
    [{ type: 'DIAGNOSTIC', signal: 'MIXED' }, /1 правильна відповідь із 2\. Уточніть/, 'Уточнити рівень'],
    [{ type: 'DIAGNOSTIC', signal: 'GOOD' }, /2 правильні відповіді із 2\. Підтвердьте/, 'Підтвердити рівень'],
    [
      { type: 'DIAGNOSTIC', signal: 'DEFERRED', deferredBy: 'Сітки' },
      /темою «Сітки»/,
      'Перевірити знання',
    ],
    [{ type: 'DIAGNOSTIC', signal: null }, /щоб визначити рівень/, 'Перевірити знання'],
  ])('радить, з чого почати: %o', async (step, advice, button) => {
    replies[PATH] = topic({
      confirmedLevel: null,
      step: { status: 'PENDING', deferredBy: null, ...step },
    });
    open('/goal/topics/html-basics');
    const level = within(await screen.findByRole('region', { name: 'Рівень знань' }));
    expect(level.getByText(advice)).toBeDefined();
    // Головною перевірка є лише там, де рівень невідомий.
    expect(level.getByRole('button', { name: button }).className.includes('bg-primary')).toBe(
      step.type === 'DIAGNOSTIC',
    );
  });

  it('помилку перевірки показує під натиснутою кнопкою', async () => {
    replies['POST /api/diagnostics/attempts'] = errorReply(409, 'QUESTIONS_UNAVAILABLE', 'Бракує питань');
    open('/goal/topics/html-basics');
    const after = await screen.findByRole('region', { name: 'Опрацювали матеріал?' });
    await userEvent.click(within(after).getByRole('button', { name: 'Перевірити знання знову' }));
    expect(after.contains(await screen.findByRole('alert'))).toBe(true);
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

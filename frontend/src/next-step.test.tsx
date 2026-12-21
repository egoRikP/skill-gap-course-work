import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const ok = (body: unknown) => ({ status: 200, body });

const GOAL = { profession: { key: 'frontend', name: 'Frontend' }, level: 'JUNIOR' };
const ROADMAP = '/api/career/roadmap';
const ACTIVE = '/api/diagnostics/attempts/active';

const step = (type: string, changes: object = {}) => ({
  topic: { key: 'dom', name: 'DOM', skill: 'JavaScript' },
  type,
  status: 'PENDING',
  targetLevel: 4,
  confirmedLevel: type === 'LEARNING' ? 1 : null,
  prerequisites: [],
  priority: 1,
  position: 1,
  completedAt: null,
  ...changes,
});
const roadmap = (changes: object) =>
  ok({ roadmap: { ...GOAL, status: 'ACTIVE', canGenerate: true, steps: [], ...changes } });

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  replies['/api/career/goal'] = ok({
    goal: { ...GOAL, selectedAt: '2026-12-20T10:00:00.000Z', topicCount: 10, initialTopics: [] },
  });
  replies['/api/career/skill-gap'] = ok({
    skillGap: {
      ...GOAL,
      coverage: 0.5,
      confirmedMatch: 0.2,
      topics: [{ gap: null }, { gap: 2 }, { gap: 0 }],
    },
  });
  replies[ACTIVE] = ok({ attempt: null });
  replies[ROADMAP] = roadmap({ steps: [step('LEARNING')] });
});

const block = async (title: string) =>
  within((await screen.findByRole('heading', { name: title })).closest('section')!);

describe('наступний крок', () => {
  it('незавершена діагностика важливіша за план', async () => {
    replies[ACTIVE] = ok({ attempt: { id: 7, topic: { key: 'css', name: 'CSS' } } });
    open('/goal');
    const link = (await block('Завершіть діагностику: CSS')).getByRole('link');
    expect(link.textContent).toBe('Продовжити діагностику');
    expect(link.getAttribute('href')).toBe('/goal/diagnostics');
  });

  it.each([
    [
      'Пройдіть початкову діагностику',
      { status: 'NOT_GENERATED', canGenerate: false },
      '/goal/diagnostics',
    ],
    ['Вивчіть тему: DOM', { steps: [step('LEARNING')] }, '/goal/topics/dom'],
    [
      'Усі вимоги виконано',
      { status: 'COMPLETED', steps: [step('LEARNING', { status: 'COMPLETED' })] },
      '/goal/skill-gap',
    ],
  ])('%s', async (title, changes, href) => {
    replies[ROADMAP] = roadmap(changes);
    open('/goal');
    const panel = await block(title);
    expect(panel.getByRole('link').getAttribute('href')).toBe(href);
    expect(panel.getByText(/Оцінено 2 з 3 тем · вимоги виконано: 1 з 3/)).toBeDefined();
  });

  it('формує Roadmap і відкриває її', async () => {
    replies[ROADMAP] = roadmap({ status: 'NOT_GENERATED' });
    replies[`POST ${ROADMAP}`] = 'offline';
    const router = open('/goal');
    const button = (await block('Сформуйте Roadmap')).getByRole('button');
    await userEvent.click(button);
    expect(await screen.findByRole('alert')).toBeDefined();

    replies[`POST ${ROADMAP}`] = roadmap({});
    await userEvent.click(button);
    expect(await screen.findByRole('heading', { name: 'Моя Roadmap' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/goal/roadmap');
  });

  it('починає діагностику теми з плану', async () => {
    replies[ROADMAP] = roadmap({ steps: [step('DIAGNOSTIC')] });
    replies['POST /api/diagnostics/attempts'] = ok({ attempt: {} });
    const router = open('/goal');
    await userEvent.click((await block('Оцініть тему: DOM')).getByRole('button'));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!;
    expect(init!.body).toBe(JSON.stringify({ topic: 'dom' }));
  });

  it('після помилки дає повторити й не ховає ціль', async () => {
    replies[ROADMAP] = errorReply(500, 'INTERNAL_ERROR', 'Помилка');
    open('/goal');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(screen.getByRole('heading', { name: 'Frontend · Junior' })).toBeDefined();
    replies[ROADMAP] = roadmap({ steps: [step('LEARNING')] });
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Вивчіть тему: DOM' })).toBeDefined();
  });

  it('на головній веде до того самого кроку', async () => {
    open('/');
    const link = (await block('Вивчіть тему: DOM')).getByRole('link');
    expect(link.getAttribute('href')).toBe('/goal/topics/dom');
  });

  it('на головній без цілі веде до її вибору', async () => {
    replies[ROADMAP] = ok({ roadmap: null });
    replies['/api/career/skill-gap'] = ok({ skillGap: null });
    open('/');
    const main = within(screen.getByRole('main'));
    expect((await main.findByRole('link', { name: 'Мій розвиток' })).getAttribute('href')).toBe(
      '/goal',
    );
  });
});

describe('вкладки цілі', () => {
  it.each([
    ['/goal', 'Огляд', 'page'],
    ['/goal/diagnostics', 'Діагностика', 'page'],
    ['/goal/skill-gap', 'Прогалини', 'page'],
    ['/goal/roadmap', 'Roadmap', 'page'],
    ['/goal/topics/dom', 'Roadmap', 'true'],
    ['/goal/topics/dom/practice', 'Roadmap', 'true'],
  ])('на %s позначено «%s»', async (path, label, current) => {
    open(path);
    const tabs = within(await screen.findByRole('navigation', { name: 'Розділи розвитку' }));
    const marked = tabs.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'));
    expect(marked.map((link) => [link.textContent, link.getAttribute('aria-current')])).toEqual([
      [label, current],
    ]);
  });
});

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { open, setupApi } from './testing';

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
  signal: null,
  deferredBy: null,
  prerequisites: [],
  priority: 1,
  position: 1,
  completedAt: null,
  ...changes,
});
const roadmap = (changes: object) =>
  ok({
    roadmap: {
      ...GOAL,
      status: 'ACTIVE',
      canGenerate: true,
      startCheck: null,
      steps: [],
      ...changes,
    },
  });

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

describe('наступний крок на головній', () => {
  it('незавершена діагностика важливіша за план', async () => {
    replies[ACTIVE] = ok({ attempt: { id: 7, topic: { key: 'css', name: 'CSS' } } });
    open('/');
    const link = (await block('Завершіть перевірку: CSS')).getByRole('link');
    expect(link.textContent).toBe('Продовжити перевірку');
    expect(link.getAttribute('href')).toBe('/goal/diagnostics');
  });

  it.each([
    [
      'Пройдіть стартову перевірку',
      { status: 'NOT_GENERATED', canGenerate: false },
      '/goal/start-check',
    ],
    [
      'Завершіть стартову перевірку',
      {
        status: 'NOT_GENERATED',
        canGenerate: false,
        startCheck: { status: 'ACTIVE', checkedTopics: 1 },
      },
      '/goal/start-check',
    ],
    ['Вивчіть тему: DOM', { steps: [step('LEARNING')] }, '/goal/topics/dom'],
    [
      'Усі вимоги виконано',
      { status: 'COMPLETED', steps: [step('LEARNING', { status: 'COMPLETED' })] },
      '/goal',
    ],
  ])('%s', async (title, changes, href) => {
    replies[ROADMAP] = roadmap(changes);
    open('/');
    const panel = await block(title);
    expect(panel.getByRole('link').getAttribute('href')).toBe(href);
    expect(panel.getByText(/Оцінено 2 з 3 тем · вимоги виконано: 1 з 3/)).toBeDefined();
  });

  it('формує дорожню карту й відкриває її', async () => {
    replies[ROADMAP] = roadmap({ status: 'NOT_GENERATED' });
    replies[`POST ${ROADMAP}`] = 'offline';
    const router = open('/');
    const button = (await block('Сформуйте дорожню карту')).getByRole('button');
    await userEvent.click(button);
    expect(await screen.findByRole('alert')).toBeDefined();

    replies[`POST ${ROADMAP}`] = roadmap({});
    await userEvent.click(button);
    expect(await screen.findByRole('heading', { name: 'Мій розвиток', level: 1 })).toBeDefined();
    expect(router.state.location.pathname).toBe('/goal');
  });

  it('починає діагностику теми з плану', async () => {
    replies[ROADMAP] = roadmap({ steps: [step('DIAGNOSTIC')] });
    replies['POST /api/diagnostics/attempts'] = ok({ attempt: {} });
    const router = open('/');
    const button = (await block('Оцініть тему: DOM')).getByRole('button');
    // Далі сторінка перевірки читає вже розпочату спробу; її вміст тут не важливий.
    replies['/api/diagnostics/attempts/active'] = 'offline';
    await userEvent.click(button);
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!;
    expect(init!.body).toBe(JSON.stringify({ topic: 'dom' }));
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

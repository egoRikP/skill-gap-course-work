import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();

const ACTIVE = '/api/diagnostics/attempts/active';
const ATTEMPTS = '/api/diagnostics/attempts';
const PAGE = '/goal/diagnostics';
const ok = (body: unknown) => ({ status: 200, body });

const topic = (n: number, confirmedLevel: number | null) => ({
  key: `topic-${n}`,
  name: `Тема ${n}`,
  skill: 'HTML',
  requiredLevel: 3,
  confirmedLevel,
});
const setTopics = (...levels: (number | null)[]) => {
  replies['/api/career/goal'] = ok({
    goal: {
      profession: { key: 'frontend', name: 'Frontend' },
      level: 'TRAINEE',
      selectedAt: '2026-12-20T10:00:00.000Z',
      initialTopics: levels.map((level, i) => topic(i + 1, level)),
    },
  });
};
const attempt = (questionId: number | null, changes: object = {}) =>
  ok({
    attempt: {
      id: 7,
      topic: { key: 'topic-1', name: 'Тема 1' },
      requiredLevel: 3,
      status: 'ACTIVE',
      answeredCount: 0,
      question: questionId && {
        id: questionId,
        format: 'SINGLE',
        prompt: `Питання №${questionId}`,
        options: [
          { key: 'a', text: 'Перший' },
          { key: 'b', text: 'Другий' },
        ],
      },
      level: null,
      previousLevel: null,
      ...changes,
    },
  });
const finished = (level: number | null) =>
  attempt(null, { status: level === null ? 'ABORTED' : 'COMPLETED', level, answeredCount: 4 });

const posted = () =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([path, init]) => [String(path).replace(ATTEMPTS, ''), JSON.parse(String(init!.body))]);
const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }));

/** Відкриває діагностику так, ніби її почали на сторінці from. */
const openFrom = (from: string) => {
  const router = open('/analytics');
  void router.navigate(PAGE, { state: { from } });
  return router;
};
const setPlan = (status: string) => {
  replies['/api/career/roadmap'] = ok({ roadmap: { status, steps: [] } });
};
const links = () =>
  within(screen.getByRole('region', { name: /рівень|Рівень|Тему/ }))
    .getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')]);

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  replies[ACTIVE] = ok({ attempt: null });
  setTopics(null, null);
  setPlan('NOT_GENERATED');
});

describe('екран діагностики', () => {
  it('без активної спроби переводить до «Мій розвиток»', async () => {
    const router = open(PAGE);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/goal'));
  });

  it('дає вийти без втрати відповідей', async () => {
    replies[ACTIVE] = attempt(1);
    const router = openFrom('/goal');
    await screen.findByText('Питання №1');
    await userEvent.click(screen.getByRole('link', { name: 'Продовжити пізніше' }));
    expect(router.state.location.pathname).toBe('/goal');
    expect(posted()).toEqual([]);
  });

  it('без цілі пропонує її обрати', async () => {
    replies['/api/career/goal'] = ok({ goal: null });
    open(PAGE);
    expect(await screen.findByRole('link', { name: 'Обрати ціль' })).toBeDefined();
  });

  it('після помилки завантаження дає повторити', async () => {
    replies[ACTIVE] = 'offline';
    open(PAGE);
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[ACTIVE] = attempt(1);
    await userEvent.click(retry);
    expect(await screen.findByText('Питання №1')).toBeDefined();
  });
});

describe('спроба', () => {
  it('проходить від старту до результату й наступної теми', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = attempt(2, { answeredCount: 1 });
    open(PAGE);
    await screen.findByText('Питання №1');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Відповісти' }).disabled).toBe(
      true,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Перший' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Другий' }));
    await click('Відповісти');

    const prompt = await screen.findByText('Питання №2');
    expect(document.activeElement?.contains(prompt)).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Другий' }).checked).toBe(false);
    expect(screen.getByText(/^Питання 2 ·/)).toBeDefined();

    replies[`${ATTEMPTS}/7/answers`] = finished(2);
    await click('Не знаю');
    const heading = await screen.findByRole('heading', { name: 'Ваш рівень: 2' });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText(/потрібен вищий рівень/)).toBeDefined();
    expect(screen.queryByText(/Було/)).toBeNull();
    expect(screen.getByText(/достатньо, щоб сформувати дорожню карту/)).toBeDefined();
    expect(links()).toEqual([
      ['До мого розвитку', '/goal'],
    ]);

    replies[ATTEMPTS] = attempt(4, { id: 8, topic: { key: 'topic-2', name: 'Тема 2' } });
    await click('Далі: Тема 2');
    expect(await screen.findByText('Питання №4')).toBeDefined();
    expect(posted()).toEqual([
      ['/7/answers', { questionId: 1, selected: ['b'] }],
      ['/7/answers', { questionId: 2, selected: [] }],
      ['', { topic: 'topic-2' }],
    ]);
  });

  it('надсилає кілька варіантів для multiple choice', async () => {
    const { attempt: base } = attempt(1).body as { attempt: { question: object } };
    replies[ACTIVE] = ok({
      attempt: { ...base, question: { ...base.question, format: 'MULTIPLE' } },
    });
    replies[`${ATTEMPTS}/7/answers`] = finished(0);
    open(PAGE);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Другий' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Перший' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Другий' }));
    await click('Відповісти');
    expect(await screen.findByRole('heading', { name: 'Рівень 1 поки не підтверджено' })).toBeDefined();
    expect(posted()).toEqual([['/7/answers', { questionId: 1, selected: ['a'] }]]);
  });

  it('показує код у питанні як текст', async () => {
    const { attempt: base } = attempt(1).body as { attempt: { question: object } };
    const prompt = 'Що робить `<a>`?\n\n```html\n<a href="/">Дім</a>\n```';
    replies[ACTIVE] = ok({ attempt: { ...base, question: { ...base.question, prompt } } });
    open(PAGE);
    expect((await screen.findByText('<a>')).tagName).toBe('CODE');
    expect(screen.getByText('<a href="/">Дім</a>').closest('pre')).not.toBeNull();
    expect(screen.queryByRole('link', { name: 'Дім' })).toBeNull();
  });

  it('після помилки лишає вибрану відповідь', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = 'offline';
    open(PAGE);
    await userEvent.click(await screen.findByRole('radio', { name: 'Перший' }));
    await click('Відповісти');
    expect((await screen.findByRole('alert')).textContent).toContain('Не вдалося з’єднатися');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Перший' }).checked).toBe(true);
  });

  it('якщо на питання вже відповіли в іншій вкладці, показує поточне', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = errorReply(409, 'QUESTION_CHANGED', 'Вже надано');
    open(PAGE);
    await screen.findByText('Питання №1');
    replies[ACTIVE] = attempt(2, { answeredCount: 1 });
    await click('Не знаю');
    expect(await screen.findByText('Питання №2')).toBeDefined();
  });

  it('перериває лише після підтвердження', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/abort`] = finished(null);
    const router = openFrom('/goal');
    await click('Перервати без результату');
    await click('Продовжити перевірку');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Перервати без результату' }));
    expect(posted()).toEqual([]);
    await click('Перервати без результату');
    await click('Так, перервати');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/goal'));
  });

  it('починає тему заново', async () => {
    replies[ACTIVE] = attempt(1, { answeredCount: 2 });
    replies[`${ATTEMPTS}/7/restart`] = attempt(3, { id: 8 });
    open(PAGE);
    await click('Почати заново');
    await click('Так, почати заново');
    expect(await screen.findByText('Питання №3')).toBeDefined();
    expect(screen.getByText(/^Питання 1 ·/)).toBeDefined();
  });

  it.each([
    ['/goal', 2, ['До мого розвитку']],
    ['/', 2, ['До мого розвитку']],
    ['/goal/topics/topic-1', 2, ['Вивчити тему', 'До мого розвитку']],
    ['/goal/topics/topic-1', 3, ['До мого розвитку']],
    // Відкрили незавершену діагностику зовсім іншої теми.
    ['/goal/topics/other', 2, ['До мого розвитку']],
  ])('коли план є, з %s після рівня %i веде до %j', async (from, level, labels) => {
    setPlan('ACTIVE');
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = finished(level);
    const router = openFrom(from);
    await click('Не знаю');
    await screen.findByRole('heading', { name: `Ваш рівень: ${level}` });
    expect(screen.getByText(/Дорожню карту вже оновлено/)).toBeDefined();
    expect(links().map(([label]) => label)).toEqual(labels);
    // Наступний крок визначає план, а не перелік початкових тем.
    expect(screen.queryByRole('button', { name: /^Далі/ })).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: labels[0]! }));
    expect(router.state.location.pathname).not.toBe(PAGE);
    // «Назад» не повертає на екран завершеної спроби.
    await router.navigate(-1);
    expect(router.state.location.pathname).toBe('/analytics');
  });

  it('тема поза початковими не дає сформувати план', async () => {
    replies[ACTIVE] = attempt(1, { topic: { key: 'extra', name: 'Додаткова' } });
    replies[`${ATTEMPTS}/7/answers`] = attempt(null, {
      topic: { key: 'extra', name: 'Додаткова' },
      status: 'COMPLETED',
      level: 2,
      answeredCount: 4,
    });
    open(PAGE);
    await click('Не знаю');
    expect(await screen.findByText(/перевірте ще хоча б одну початкову тему/)).toBeDefined();
    expect(links()).toEqual([['До мого розвитку', '/goal']]);
    expect(screen.getByRole('button', { name: 'Далі: Тема 1' })).toBeDefined();
  });

  it.each([
    [1, 3, 'Було 1 → стало 3', 'Вимогу вашої цілі виконано'],
    [0, 2, 'Було 0 → стало 2', 'потрібен вищий рівень'],
    [2, 2, 'Рівень не змінився: 2', 'потрібен вищий рівень'],
  ])(
    'після повторної діагностики з %i до %i порівнює рівні',
    async (previousLevel, level, text, verdict) => {
      replies[ACTIVE] = attempt(1);
      replies[`${ATTEMPTS}/7/answers`] = attempt(null, {
        status: 'COMPLETED',
        answeredCount: 4,
        level,
        previousLevel,
      });
      open(PAGE);
      await click('Не знаю');
      expect(await screen.findByText(text)).toBeDefined();
      expect(screen.getByText(new RegExp(verdict))).toBeDefined();
    },
  );

  it('нестачу питань не показує як рівень 0', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = finished(null);
    open(PAGE);
    await click('Не знаю');
    expect(await screen.findByRole('heading', { name: 'Тему не оцінено' })).toBeDefined();
    expect(screen.queryByText(/сформувати дорожню/)).toBeNull();
    expect(links()).toEqual([['До мого розвитку', '/goal']]);
  });
});

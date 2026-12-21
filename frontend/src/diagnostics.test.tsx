import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();

const ACTIVE = '/api/diagnostics/attempts/active';
const ATTEMPTS = '/api/diagnostics/attempts';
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

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  replies[ACTIVE] = ok({ attempt: null });
  setTopics(null, null);
});

describe('перелік тем', () => {
  it('окремо показує невідомі теми й оцінені, зокрема з рівнем 0', async () => {
    setTopics(null, 0, 4);
    open('/goal/diagnostics');
    await screen.findByRole('heading', { name: 'Початкові теми: оцінено 2 з 3' });
    const [unknown, assessed] = screen.getAllByRole('list');
    expect(within(unknown!).getByText('Не оцінено')).toBeDefined();
    expect(within(unknown!).getAllByRole('listitem')).toHaveLength(1);
    expect(within(assessed!).getByText('Рівень 0')).toBeDefined();
    expect(within(assessed!).getByText('Рівень 4')).toBeDefined();
    expect(screen.getByText(/Для Roadmap цього вже достатньо/)).toBeDefined();
  });

  it('коли все оцінено, повтор необов’язковий', async () => {
    setTopics(1, 2);
    open('/goal/diagnostics');
    expect(await screen.findByText(/не обов’язково/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Повторити діагностику: Тема 1' })).toBeDefined();
  });

  it('без цілі пропонує її обрати', async () => {
    replies['/api/career/goal'] = ok({ goal: null });
    open('/goal/diagnostics');
    expect(await screen.findByRole('link', { name: 'Обрати ціль' })).toBeDefined();
  });

  it('після помилки завантаження дає повторити', async () => {
    replies[ACTIVE] = 'offline';
    open('/goal/diagnostics');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[ACTIVE] = ok({ attempt: null });
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Початкові теми: оцінено 0 з 2' })).toBeDefined();
  });

  it('пояснює, чому тему не можна почати', async () => {
    replies[ATTEMPTS] = errorReply(409, 'QUESTIONS_UNAVAILABLE', 'Для цієї теми бракує питань');
    open('/goal/diagnostics');
    await click('Пройти діагностику: Тема 1');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('бракує питань');
    // Помилка стоїть у рядку натиснутої теми й отримує фокус, тому її видно і на телефоні.
    expect(alert.closest('li')!.textContent).toContain('Тема 1');
    expect(document.activeElement?.contains(alert)).toBe(true);
  });

  it('не підміняє обрану тему незавершеною з іншої вкладки', async () => {
    replies[ATTEMPTS] = errorReply(409, 'ACTIVE_ATTEMPT_EXISTS', 'Спершу завершіть тему «Тема 2»');
    open('/goal/diagnostics');
    await click('Пройти діагностику: Тема 1');
    expect((await screen.findByRole('alert')).textContent).toContain('«Тема 2»');

    replies[ACTIVE] = attempt(5, { topic: { key: 'topic-2', name: 'Тема 2' } });
    await click('Відкрити незавершену');
    expect(await screen.findByText('Питання №5')).toBeDefined();
  });
});

describe('спроба', () => {
  it('проходить від старту до результату й наступної теми', async () => {
    replies[ATTEMPTS] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = attempt(2, { answeredCount: 1 });
    open('/goal/diagnostics');
    await click('Пройти діагностику: Тема 1');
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
    const heading = await screen.findByRole('heading', { name: 'Підтверджений рівень знань: 2' });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText(/потрібен вищий рівень/)).toBeDefined();
    expect(screen.queryByText(/Було/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Далі: Тема 2' })).toBeDefined();

    await click('До переліку тем');
    expect(screen.getByRole('heading', { name: 'Початкові теми: оцінено 1 з 2' })).toBeDefined();
    expect(posted()).toEqual([
      ['', { topic: 'topic-1' }],
      ['/7/answers', { questionId: 1, selected: ['b'] }],
      ['/7/answers', { questionId: 2, selected: [] }],
    ]);
  });

  it('надсилає кілька варіантів для multiple choice', async () => {
    const { attempt: base } = attempt(1).body as { attempt: { question: object } };
    replies[ACTIVE] = ok({
      attempt: { ...base, question: { ...base.question, format: 'MULTIPLE' } },
    });
    replies[`${ATTEMPTS}/7/answers`] = finished(0);
    open('/goal/diagnostics');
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
    open('/goal/diagnostics');
    expect((await screen.findByText('<a>')).tagName).toBe('CODE');
    expect(screen.getByText('<a href="/">Дім</a>').closest('pre')).not.toBeNull();
    expect(screen.queryByRole('link', { name: 'Дім' })).toBeNull();
  });

  it('після помилки лишає вибрану відповідь', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = 'offline';
    open('/goal/diagnostics');
    await userEvent.click(await screen.findByRole('radio', { name: 'Перший' }));
    await click('Відповісти');
    expect((await screen.findByRole('alert')).textContent).toContain('Не вдалося з’єднатися');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Перший' }).checked).toBe(true);
  });

  it('якщо на питання вже відповіли в іншій вкладці, показує поточне', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = errorReply(409, 'QUESTION_CHANGED', 'Вже надано');
    open('/goal/diagnostics');
    await screen.findByText('Питання №1');
    replies[ACTIVE] = attempt(2, { answeredCount: 1 });
    await click('Не знаю');
    expect(await screen.findByText('Питання №2')).toBeDefined();
  });

  it('перериває лише після підтвердження', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/abort`] = finished(null);
    open('/goal/diagnostics');
    await click('Перервати без результату');
    await click('Продовжити тему');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Перервати без результату' }));
    expect(posted()).toEqual([]);
    await click('Перервати без результату');
    await click('Так, перервати');
    const heading = await screen.findByRole('heading', { name: 'Початкові теми: оцінено 0 з 2' });
    expect(document.activeElement).toBe(heading);
  });

  it('починає тему заново', async () => {
    replies[ACTIVE] = attempt(1, { answeredCount: 2 });
    replies[`${ATTEMPTS}/7/restart`] = attempt(3, { id: 8 });
    open('/goal/diagnostics');
    await click('Почати заново');
    await click('Так, почати заново');
    expect(await screen.findByText('Питання №3')).toBeDefined();
    expect(screen.getByText(/^Питання 1 ·/)).toBeDefined();
  });

  it('після теми поза початковими веде до оновленої Roadmap', async () => {
    setTopics(3, 3);
    replies[ACTIVE] = attempt(1, { topic: { key: 'extra', name: 'Додаткова' } });
    replies[`${ATTEMPTS}/7/answers`] = attempt(null, {
      topic: { key: 'extra', name: 'Додаткова' },
      requiredLevel: 4,
      status: 'COMPLETED',
      level: 2,
      answeredCount: 4,
    });
    replies['/api/career/roadmap'] = ok({ roadmap: null });
    const router = open('/goal/diagnostics');
    await click('Не знаю');
    await screen.findByRole('heading', { name: 'Підтверджений рівень знань: 2' });
    expect(screen.getByText(/Roadmap враховує цей результат/)).toBeDefined();
    expect(screen.getByText(/потрібен 4/)).toBeDefined();
    expect(screen.getByText(/потрібен вищий рівень/)).toBeDefined();
    await userEvent.click(screen.getByRole('link', { name: 'До Roadmap' }));
    expect(router.state.location.pathname).toBe('/goal/roadmap');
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
      open('/goal/diagnostics');
      await click('Не знаю');
      expect(await screen.findByText(text)).toBeDefined();
      expect(screen.getByText(new RegExp(verdict))).toBeDefined();
    },
  );

  it('нестачу питань не показує як рівень 0', async () => {
    replies[ACTIVE] = attempt(1);
    replies[`${ATTEMPTS}/7/answers`] = finished(null);
    open('/goal/diagnostics');
    await click('Не знаю');
    expect(await screen.findByRole('heading', { name: 'Тему не оцінено' })).toBeDefined();
    await click('До переліку тем');
    expect(screen.getByRole('heading', { name: 'Початкові теми: оцінено 0 з 2' })).toBeDefined();
  });
});

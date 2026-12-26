import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const PATH = '/api/career/roadmap/topics/html-basics/practice';
const PAGE = '/goal/topics/html-basics/practice';
const ok = (body: unknown) => ({ status: 200, body });

const question = (id: number, format = 'SINGLE') => ({
  id,
  format,
  prompt: `Питання №${id}`,
  options: [
    { key: 'a', text: 'Перший' },
    { key: 'b', text: 'Другий' },
  ],
});
const practice = (questions: object[]) =>
  ok({
    practice: { topic: { key: 'html-basics', name: 'Основи HTML' }, revision: 'r1', questions },
  });
const reviewed = (id: number, selected: string[], correct: string[], format = 'SINGLE') => ({
  ...question(id, format),
  selected,
  correct,
  isCorrect: selected.join() === correct.join(),
  explanation: `Пояснення ${id}`,
  source: 'https://example.com/',
});
const posted = () =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([path, init]) => [String(path), JSON.parse(String(init!.body))]);
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

/** Перше питання: «Другий». */
async function answerFirst() {
  await userEvent.click(await screen.findByRole('radio', { name: 'Другий' }));
  await click('Перевірити відповідь');
}
/** Відповідає на два питання: «Другий» і «Перший» + «Другий». */
async function finish() {
  await answerFirst();
  await click('Наступне питання');
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Перший' }));
  await userEvent.click(screen.getByRole('checkbox', { name: 'Другий' }));
  await click('Перевірити відповідь');
  await click('Завершити');
}
const ACTIONS = ['Перевірити знання', 'До матеріалів', 'Практика ще раз'];
/** Дії підсумку за порядком; головна — перша. */
const actions = () =>
  within(screen.getByRole('region', { name: /^Правильно/ }))
    .getAllByText((text) => ACTIONS.includes(text))
    .map(({ textContent }) => textContent);

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  replies[PATH] = practice([question(1), question(2, 'MULTIPLE')]);
  replies[`POST ${PATH}`] = ok({
    result: {
      correctCount: 1,
      total: 2,
      questions: [reviewed(1, ['b'], ['a']), reviewed(2, ['a', 'b'], ['a', 'b'], 'MULTIPLE')],
    },
  });
});

describe('практика', () => {
  it('пояснює відповідь одразу після підтвердження', async () => {
    open(PAGE);
    await screen.findByRole('heading', { name: 'Питання 1 з 2' });
    await userEvent.click(screen.getByRole('radio', { name: 'Другий' }));
    // Сам вибір ще не є відповіддю.
    expect(posted()).toEqual([]);
    expect(screen.queryByText('Пояснення 1')).toBeNull();

    await click('Перевірити відповідь');
    const verdict = await screen.findByText('Неправильно');
    expect(document.activeElement?.contains(verdict)).toBe(true);
    expect(screen.getByRole('heading', { name: 'Питання 1 з 2' })).toBeDefined();
    expect(screen.getByText('Пояснення 1')).toBeDefined();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'ПершийПравильна відповідь',
      'ДругийВаша відповідь',
    ]);
    expect(posted()).toEqual([
      [PATH, { revision: 'r1', answers: [{ questionId: 1, selected: ['b'] }] }],
    ]);
  });

  it('після помилок радить матеріал, але не закриває перевірки', async () => {
    open(PAGE);
    await finish();
    const heading = await screen.findByRole('heading', { name: 'Правильно 1 з 2' });
    expect(document.activeElement).toBe(heading);
    expect(posted()[1]![1].answers).toEqual([
      { questionId: 1, selected: ['b'] },
      { questionId: 2, selected: ['a', 'b'] },
    ]);
    expect(screen.queryByText('Пояснення 1')).toBeNull();
    expect(screen.getByText(/^Перегляньте матеріал.*Практика не змінює ваш рівень\.$/)).toBeDefined();
    expect(actions()).toEqual(['До матеріалів', 'Перевірити знання', 'Практика ще раз']);
  });

  it('без помилок радить перевірити знання', async () => {
    replies[PATH] = practice([question(1)]);
    replies[`POST ${PATH}`] = ok({
      result: { correctCount: 1, total: 1, questions: [reviewed(1, ['b'], ['b'])] },
    });
    open(PAGE);
    await answerFirst();
    expect(await screen.findByText('Правильно')).toBeDefined();
    expect(screen.getByText('Ваша відповідь, правильна')).toBeDefined();
    await click('Завершити');
    expect(actions()).toEqual(['Перевірити знання', 'До матеріалів', 'Практика ще раз']);
  });

  it.each([
    ['SINGLE', 'radio'],
    ['MULTIPLE', 'checkbox'],
  ])('«Не знаю» пропускає питання %s попри позначений варіант', async (format, role) => {
    replies[`POST ${PATH}`] = ok({
      result: { correctCount: 0, total: 1, questions: [reviewed(1, [], ['a'])] },
    });
    replies[PATH] = practice([question(1, format)]);
    open(PAGE);
    // Уже позначений варіант не має потрапити у відповідь.
    await userEvent.click(await screen.findByRole(role, { name: 'Другий' }));
    await click('Не знаю');
    expect(await screen.findByText('Пропущено')).toBeDefined();
    expect(screen.getByText('Правильна відповідь')).toBeDefined();
    expect(posted()[0]![1]).toEqual({
      revision: 'r1',
      answers: [{ questionId: 1, selected: [] }],
    });
  });

  it('після помилки надсилає ту саму відповідь ще раз', async () => {
    const result = replies[`POST ${PATH}`]!;
    replies[`POST ${PATH}`] = 'offline';
    open(PAGE);
    await answerFirst();
    expect(await screen.findByRole('alert')).toBeDefined();
    replies[`POST ${PATH}`] = result;
    await click('Перевірити відповідь');
    await screen.findByText('Пояснення 1');
    expect(posted()[1]).toEqual(posted()[0]);
  });

  it('якщо питання змінилися, пропонує почати знову', async () => {
    replies[`POST ${PATH}`] = errorReply(409, 'PRACTICE_CHANGED', 'Питання оновилися');
    open(PAGE);
    await answerFirst();
    await click('Почати знову');
    expect(await screen.findByRole('heading', { name: 'Питання 1 з 2' })).toBeDefined();
  });

  it('дає повторити практику або перевірити знання', async () => {
    const router = open(PAGE);
    await finish();
    await click('Практика ще раз');
    await screen.findByRole('heading', { name: 'Питання 1 з 2' });
    await finish();
    replies['POST /api/diagnostics/attempts'] = ok({ attempt: {} });
    await click('Перевірити знання');
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    expect(router.state.location.state).toEqual({ from: '/goal/topics/html-basics' });
    expect(posted().at(-1)).toEqual(['/api/diagnostics/attempts', { topic: 'html-basics' }]);
  });

  it('повідомляє, що питань немає', async () => {
    replies[PATH] = practice([]);
    open(PAGE);
    await screen.findByRole('heading', { name: 'Практичних питань поки немає' });
    expect(screen.getByRole('link', { name: 'До матеріалів' }).getAttribute('href')).toBe(
      '/goal/topics/html-basics',
    );
  });

  it('тема поза картою недоступна', async () => {
    replies[PATH] = ok({ practice: null });
    open(PAGE);
    expect(
      await screen.findByRole('heading', { name: 'Теми немає у вашій дорожній карті' }),
    ).toBeDefined();
  });
});

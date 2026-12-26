import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();

const PROFESSIONS = '/api/market/professions';
const FRONTEND = '/api/market/analytics?profession=frontend&level=JUNIOR';
const BACKEND = '/api/market/analytics?profession=backend-nodejs&level=JUNIOR';
const GOAL = '/api/career/goal';
const ok = (body: unknown) => ({ status: 200, body });
const professions = (...keys: string[]) =>
  ok({
    professions: keys.map((key) => ({ key, name: key, levels: ['JUNIOR'], years: [], skills: [] })),
  });
const sample = (skill?: string) =>
  ok({
    sampleSize: skill ? 20 : 0,
    minSampleSize: 30,
    sources: skill ? ['djinni-recruitment-english'] : [],
    period: skill ? { from: '2020-01', to: '2023-09' } : null,
    skills: skill ? [{ key: skill, name: skill, vacancyCount: 16, share: 0.8 }] : [],
    pairs: [],
    triples: [],
  });

beforeEach(() => {
  replies[PROFESSIONS] = professions('frontend', 'backend-nodejs');
  replies[FRONTEND] = sample('JavaScript');
  replies[BACKEND] = sample('SQL');
});

const main = () => within(screen.getByRole('main'));

describe('навички на головній', () => {
  it('перемикає рейтинг між Frontend і Backend та веде до аналітики', async () => {
    replies[PROFESSIONS] = professions('frontend', 'backend-nodejs', 'full-stack', 'data-analyst');
    open('/');
    const preview = within(screen.getByRole('region', { name: 'Затребувані навички' }));
    await preview.findByRole('tab', { name: 'Backend' });
    expect(preview.getAllByRole('tab').map(({ textContent }) => textContent)).toEqual([
      'Frontend',
      'Backend',
    ]);
    expect(await preview.findByText('JavaScript')).toBeDefined();
    expect(preview.getByText('80%')).toBeDefined();
    expect(
      preview.getByRole('link', { name: 'Переглянути всі напрями' }).getAttribute('href'),
    ).toBe('/analytics');
    await userEvent.click(preview.getByRole('tab', { name: 'Backend' }));
    expect(await preview.findByText('SQL')).toBeDefined();
    expect(preview.queryByText('JavaScript')).toBeNull();
    expect(preview.queryByText(/Також|full-stack|data-analyst/)).toBeNull();
  });

  it('пояснює частку без відомостей про вибірку', async () => {
    open('/');
    const preview = within(screen.getByRole('region', { name: 'Затребувані навички' }));
    await preview.findByText('JavaScript');
    expect(preview.getByText('Частка проаналізованих вакансій, у яких згадується навичка')).toBeDefined();
    expect(preview.queryByText(/Djinni|20 вакансій|2020|2023|вибірка/i)).toBeNull();
  });

  it('після збою одного напряму лишає перемикач і дає повторити', async () => {
    replies[BACKEND] = 'offline';
    open('/');
    await userEvent.click(await screen.findByRole('tab', { name: 'Backend' }));
    expect(await screen.findByRole('button', { name: 'Спробувати ще раз' })).toBeDefined();
    await userEvent.click(screen.getByRole('tab', { name: 'Frontend' }));
    expect(await screen.findByText('JavaScript')).toBeDefined();
  });

  it('без вакансій Backend перемикача немає', async () => {
    replies[PROFESSIONS] = professions('frontend');
    open('/');
    expect(await screen.findByText('Frontend Junior')).toBeDefined();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('приховує картку, якщо даних немає', async () => {
    replies[PROFESSIONS] = professions('frontend');
    replies[FRONTEND] = sample();
    open('/');
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Затребувані навички' })).toBeNull(),
    );
    expect(await main().findByRole('link', { name: 'Зареєструватися' })).toBeDefined();
  });
});

describe('як це працює', () => {
  it('показує чотири кроки й не показує окремого прикладу прогалин', async () => {
    open('/');
    await main().findByRole('link', { name: 'Зареєструватися' });
    const steps = within(screen.getByRole('region', { name: 'Як це працює' }));
    expect(steps.getAllByRole('heading', { level: 3 }).map(({ textContent }) => textContent)).toEqual([
      'Оберіть свою ціль',
      'Визначте прогалини',
      'Отримайте дорожню карту',
      'Розвивайте навички',
    ]);
    expect(main().queryByRole('region', { name: 'Приклад: ціль Frontend Junior' })).toBeNull();
  });
});

describe('основна кнопка головної', () => {
  const signIn = () => {
    replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  };
  const goal = {
    profession: { key: 'frontend', name: 'Frontend' },
    level: 'JUNIOR',
    selectedAt: '2026-12-20T10:00:00.000Z',
    topicCount: 10,
    initialTopics: [],
  };

  it('гостя веде до реєстрації й не запитує ціль', async () => {
    open('/');
    const link = await main().findByRole('link', { name: 'Зареєструватися' });
    expect(link.getAttribute('href')).toBe('/register');
    expect(main().queryByRole('link', { name: 'Переглянути аналітику' })).toBeNull();
    expect(fetchMock.mock.calls.some(([path]) => String(path) === GOAL)).toBe(false);
  });

  it.each([
    ['Обрати ціль', null],
    ['Мій розвиток', goal],
  ])('користувачу показує «%s»', async (name, current) => {
    signIn();
    replies[GOAL] = ok({ goal: current });
    open('/');
    // Доки невідомо, хто відкрив сторінку, реєстрацію не пропонуємо.
    expect(main().queryByRole('link', { name: 'Зареєструватися' })).toBeNull();
    const link = await main().findByRole('link', { name });
    expect(link.getAttribute('href')).toBe('/goal');
    expect(main().queryByRole('link', { name: 'Зареєструватися' })).toBeNull();
  });

  it('після збою завантаження цілі дає повторити', async () => {
    signIn();
    replies[GOAL] = 'offline';
    open('/');
    expect((await screen.findByRole('alert')).textContent).toBe('Не вдалося завантажити ціль.');
    replies[GOAL] = ok({ goal });
    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));
    expect(await main().findByRole('link', { name: 'Мій розвиток' })).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('після збою перевірки входу дає повторити', async () => {
    replies['/api/auth/me'] = 'offline';
    open('/');
    expect((await screen.findByRole('alert')).textContent).toBe('Не вдалося перевірити вхід.');
    signIn();
    replies[GOAL] = ok({ goal: null });
    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));
    expect(await main().findByRole('link', { name: 'Обрати ціль' })).toBeDefined();
  });
});

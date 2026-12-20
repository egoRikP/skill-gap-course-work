import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { formatCount, formatPeriod, formatVacancies } from './format';
import { open, setupApi } from './testing';

const { replies } = setupApi();

const PROFESSIONS = '/api/market/professions';
const JUNIOR = '/api/market/analytics?profession=frontend&level=JUNIOR';
const TRAINEE_2020 = '/api/market/analytics?profession=frontend&level=TRAINEE&year=2020';

const sample = (changes: object = {}) => ({
  status: 200,
  body: {
    sampleSize: 1086,
    minSampleSize: 30,
    sources: ['djinni-recruitment-english'],
    period: { from: '2020-01', to: '2023-09' },
    skills: [
      { key: 'javascript', name: 'JavaScript', vacancyCount: 879, share: 879 / 1086 },
      { key: 'git', name: 'Git', vacancyCount: 483, share: 483 / 1086 },
    ],
    ...changes,
  },
});
const EMPTY = sample({ sampleSize: 0, sources: [], period: null, skills: [] });

beforeEach(() => {
  replies[PROFESSIONS] = {
    status: 200,
    body: {
      professions: [
        { key: 'frontend', name: 'Frontend', levels: ['TRAINEE', 'JUNIOR'], years: [2023, 2020] },
      ],
    },
  };
  replies[JUNIOR] = sample();
});

describe('сторінка аналітики', () => {
  it('показує гостю вибірку, джерело, період і частоти', async () => {
    open('/analytics');
    const row = within(await screen.findByRole('row', { name: /JavaScript/ }));
    expect(row.getByText('81%')).toBeDefined();
    expect(row.getByText('879')).toBeDefined();
    expect(screen.getByText('Djinni')).toBeDefined();
    expect(screen.getByText('січень 2020 – вересень 2023')).toBeDefined();
    expect(screen.queryByText('Недостатня вибірка')).toBeNull();
  });

  it('застосовує фільтри, зберігає їх в адресі та скидає', async () => {
    replies['/api/market/analytics?profession=frontend&level=TRAINEE'] = sample();
    replies[TRAINEE_2020] = sample({ sampleSize: 29 });
    const router = open('/analytics');

    await userEvent.selectOptions(await screen.findByLabelText('Професійний рівень'), 'TRAINEE');
    await userEvent.selectOptions(screen.getByLabelText('Період'), '2020');
    expect(await screen.findByText('Недостатня вибірка')).toBeDefined();
    expect(router.state.location.search).toBe('?level=TRAINEE&year=2020');

    await userEvent.click(screen.getByRole('button', { name: 'Скинути' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.getByLabelText<HTMLSelectElement>('Професійний рівень').value).toBe('JUNIOR');
  });

  it('відновлює фільтри з адреси, а некоректні ігнорує', async () => {
    replies[TRAINEE_2020] = sample({ sampleSize: 30 });
    open('/analytics?profession=unknown&level=TRAINEE&year=2020');
    await screen.findByRole('row', { name: /JavaScript/ });
    expect(screen.getByLabelText<HTMLSelectElement>('Період').value).toBe('2020');
    expect(screen.queryByText('Недостатня вибірка')).toBeNull();
  });

  it('пояснює порожню вибірку та пропонує скинути фільтри', async () => {
    replies[TRAINEE_2020] = EMPTY;
    open('/analytics?level=TRAINEE&year=2020');
    await screen.findByRole('heading', { name: 'Немає вакансій за вибраними параметрами' });
    expect(screen.queryByRole('table')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Скинути фільтри' }));
    expect(await screen.findByRole('row', { name: /JavaScript/ })).toBeDefined();
  });

  it('показує помилку й завантажує дані після повтору', async () => {
    replies[JUNIOR] = 'offline';
    open('/analytics');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[JUNIOR] = sample();
    await userEvent.click(retry);
    expect(await screen.findByRole('row', { name: /JavaScript/ })).toBeDefined();
  });

  it('повідомляє, що дані ще не завантажено', async () => {
    replies[PROFESSIONS] = { status: 200, body: { professions: [] } };
    open('/analytics');
    expect(await screen.findByRole('heading', { name: 'Даних ще немає' })).toBeDefined();
  });
});

describe('блок на головній', () => {
  it('показує реальні частоти', async () => {
    open('/');
    expect(await screen.findByText('81%')).toBeDefined();
    expect(
      screen.getByText(/вибірка Djinni, 1.086 вакансій, січень 2020 – вересень 2023/),
    ).toBeDefined();
    expect(screen.queryByText(/Вибірка мала/)).toBeNull();
  });

  it('попереджає про малу вибірку й показує її без дат', async () => {
    replies[JUNIOR] = sample({ sampleSize: 12, period: null });
    open('/');
    expect(await screen.findByText(/вибірка Djinni, 12 вакансій\. Вибірка мала/)).toBeDefined();
  });

  it('зникає, якщо даних немає', async () => {
    replies[JUNIOR] = EMPTY;
    open('/');
    await waitFor(() => expect(screen.queryByText('Затребувані навички')).toBeNull());
    expect(screen.getByRole('link', { name: 'Переглянути аналітику' })).toBeDefined();
  });
});

describe('форматування', () => {
  it('відмінює іменники', () => {
    const skills = (count: number) => formatCount(count, ['навичка', 'навички', 'навичок']);
    expect([1, 2, 5, 11, 21, 22].map(skills)).toEqual([
      '1 навичка',
      '2 навички',
      '5 навичок',
      '11 навичок',
      '21 навичка',
      '22 навички',
    ]);
    expect(formatVacancies(0)).toBe('0 вакансій');
  });

  it('не повторює місяць для періоду в один місяць', () => {
    expect(formatPeriod({ from: '2022-05', to: '2022-05' })).toBe('травень 2022');
  });
});

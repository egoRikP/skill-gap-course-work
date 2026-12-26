import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { formatMonths } from './format';
import { chartScale, spreadLabels } from './market/TrendChart';
import { open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();

const TRENDS = '/api/market/trends?profession=frontend&level=JUNIOR';
const VIEW = '/analytics?view=trends';
const SKILLS = ['React', 'Angular', 'Vue', 'Git', 'CSS'].map((name) => ({
  key: name.toLowerCase(),
  name,
}));
const ALL_MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/** Рік: N і кількість згадок кожної навички. */
const year = (value: number, sampleSize: number, counts: number[], coveredMonths = ALL_MONTHS) => ({
  year: value,
  sampleSize,
  coveredMonths,
  isPartial: coveredMonths.length > 0 && coveredMonths.length < 12,
  counts,
});

function trends(names: string[], years: ReturnType<typeof year>[], changes: object = {}) {
  const skills = SKILLS.filter(({ name }) => names.includes(name));
  return {
    status: 200,
    body: {
      sampleSize: years.reduce((sum, { sampleSize }) => sum + sampleSize, 0),
      minSampleSize: 30,
      sources: ['djinni-recruitment-english'],
      period: { from: '2020-01', to: '2023-09' },
      undatedCount: 0,
      skills,
      years: years.map(({ counts, ...rest }) => ({
        ...rest,
        skills: skills.map(({ key }, i) => ({
          key,
          vacancyCount: counts[i]!,
          share: rest.sampleSize > 0 ? counts[i]! / rest.sampleSize : null,
        })),
      })),
      ...changes,
    },
  };
}

const table = async () => within(await screen.findByRole('table'));
const cells = async (name: string | RegExp) =>
  within((await table()).getByRole('row', { name }))
    .getAllByRole('cell')
    .map(({ textContent }) => textContent);
const dot = async (name: string) =>
  (await table()).getByRole('rowheader', { name }).querySelector('[aria-hidden]')!.className;

beforeEach(() => {
  replies['/api/market/professions'] = {
    status: 200,
    body: {
      professions: [
        { key: 'frontend', name: 'Frontend', levels: ['JUNIOR'], years: [2023, 2020], skills: SKILLS, profiles: [] },
      ],
    },
  };
  replies[TRENDS] = trends(['React', 'Angular'], [year(2020, 100, [50, 40]), year(2021, 200, [120, 60])]);
});

describe('динаміка технологій', () => {
  it('без вибору показує найчастіші технології, їхні частоти й вибірку графіка', async () => {
    open(VIEW);
    expect(await cells(/^React/)).toEqual(['50%', '60%']);
    expect(await cells(/^Вакансій у вибірці/)).toEqual(['100', '200']);
    expect(screen.getByRole('status').textContent).toBe('Обсяг вибірки: 300 вакансій');
    expect(screen.getByRole('img', { name: /React, Angular/ })).toBeDefined();
    expect(screen.getByText(/Показано найчастіші технології/)).toBeDefined();
    expect(screen.getByText(/Шкала графіка починається з 27%/)).toBeDefined();
    expect(screen.queryByText(/Мала вибірка|Недостатньо даних|Неповн/)).toBeNull();
    // Загальна аналітика тут не потрібна.
    expect(fetchMock.mock.calls.some(([path]) => String(path).includes('/analytics?'))).toBe(false);
  });

  it('фільтр періоду неактивний, а вибраний рік повертається в інших розділах', async () => {
    replies['/api/market/analytics?profession=frontend&level=JUNIOR&year=2020'] = {
      status: 200,
      body: { sampleSize: 0, minSampleSize: 30, sources: [], period: null, skills: [], pairs: [], triples: [] },
    };
    const router = open(`${VIEW}&year=2020`);
    await table();
    const period = screen.getByLabelText<HTMLSelectElement>('Період');
    expect(period.disabled).toBe(true);
    expect(period.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Скинути' })).toBeNull();

    await userEvent.click(screen.getByRole('tab', { name: 'Огляд ринку' }));
    expect(router.state.location.search).toBe('?year=2020');
    await waitFor(() => expect(period.value).toBe('2020'));
    expect(period.disabled).toBe(false);
  });

  it('розрізняє відсутність даних і нульову частоту', async () => {
    replies[TRENDS] = trends(['React'], [year(2020, 40, [0]), year(2021, 0, [0], []), year(2022, 40, [10])]);
    open(VIEW);
    expect(await cells(/^React/)).toEqual(['0%', '—немає даних', '25%']);
    expect(screen.getByText(/вакансій за цей рік немає/)).toBeDefined();
    // Нуль має маркер, рік без вакансій — ні, і лінія через нього не проходить.
    const chart = screen.getByRole('img', { name: /React/ });
    expect(chart.querySelectorAll('.rounded-full')).toHaveLength(2);
    expect(chart.querySelectorAll('line')).toHaveLength(0);
    // Шкала охоплює дані із запасом, а не всі 0–100%.
    expect(chart.textContent).toContain('25%');
    expect(chart.textContent).not.toContain('100%');
    expect(screen.queryByText(/Шкала графіка починається/)).toBeNull();
  });

  it('позначає малі вибірки й неповні роки', async () => {
    replies[TRENDS] = trends(
      ['React'],
      [year(2020, 30, [3]), year(2021, 29, [3]), year(2022, 40, [4]), year(2023, 50, [5], [1, 2, 3])],
      { undatedCount: 2 },
    );
    open(VIEW);
    expect(await cells(/^Вакансій у вибірці/)).toEqual(['30', '29мало даних', '40', '50']);
    expect(screen.getByText('Мала вибірка')).toBeDefined();
    expect(screen.getByText(/Менше 30 вакансій за рік: 2021 \(29\)/)).toBeDefined();
    expect(screen.getByRole('columnheader', { name: '2023*' })).toBeDefined();
    expect(screen.getByText(/2023 \(січень – березень\)/)).toBeDefined();
    expect(screen.getByText(/без дати публікації: 2 вакансії/)).toBeDefined();
    const chart = screen.getByRole('img', { name: /React/ });
    expect(chart.querySelectorAll('line[stroke-dasharray]')).toHaveLength(2);
    expect(chart.querySelectorAll('.border-series-1')).toHaveLength(1);
  });

  it('попереджає, якщо надійних років замало для висновку', async () => {
    replies[TRENDS] = trends(['React'], [year(2020, 4, [1]), year(2021, 56, [30])]);
    open(VIEW);
    const warning = await screen.findByText('Недостатньо даних для висновку про динаміку');
    // Попередження читають до графіка, а не після нього.
    const chart = screen.getByRole('img', { name: /React/ });
    expect(warning.compareDocumentPosition(chart)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('порівнює до чотирьох технологій і не змінює кольорів решти', async () => {
    const years = [year(2020, 100, [50, 40, 30, 20])];
    replies[`${TRENDS}&skills=react%2Cangular%2Cvue%2Cgit`] = trends(['React', 'Angular', 'Vue', 'Git'], years);
    replies[`${TRENDS}&skills=angular%2Cvue%2Cgit`] = trends(['Angular', 'Vue', 'Git'], years);
    const router = open(`${VIEW}&skills=react,angular,vue,git,css`);
    expect(await screen.findByText(/перші 4 з 5 вибраних/)).toBeDefined();
    const color = await dot('Angular');

    await userEvent.click(screen.getByRole('combobox', { name: 'Пошук технологій' }));
    expect(screen.getByText(/Можна вибрати до 4 технологій/)).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати React' }));
    expect(router.state.location.search).toBe('?view=trends&skills=angular%2Cvue%2Cgit');
    await waitFor(async () => expect((await table()).queryByText('React')).toBeNull());
    expect(await dot('Angular')).toBe(color);
  });

  it('пояснює порожню вибірку та дає повторити після помилки', async () => {
    replies[TRENDS] = 'offline';
    open(VIEW);
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[TRENDS] = trends([], [], { period: null, undatedCount: 3 });
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Немає даних для динаміки' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Динаміка', selected: true })).toBeDefined();
  });
});

describe('допоміжні функції', () => {
  it('описує місяці неповного року', () => {
    expect(formatMonths([5])).toBe('травень');
    expect(formatMonths([1, 2, 3])).toBe('січень – березень');
    expect(formatMonths([1, 2, 12])).toBe('3 із 12 місяців');
  });

  it('масштабує шкалу до даних ±3 відсоткові пункти у межах 0–100%', () => {
    expect(chartScale([0.627, null, 0.822])).toEqual({
      min: 59,
      max: 86,
      ticks: [85, 80, 75, 70, 65, 60],
    });
    expect(chartScale([0.5])).toEqual({ min: 47, max: 53, ticks: [52, 50, 48] });
    expect(chartScale([0, 0.6]).ticks.at(-1)).toBe(0);
    expect(chartScale([0, 1])).toMatchObject({ min: 0, max: 100 });
    expect(chartScale([null])).toMatchObject({ min: 0, max: 100 });
  });

  it('розсуває близькі підписи й лишає їх у межах графіка', () => {
    const tops = (...values: number[]) =>
      spreadLabels(values.map((top) => ({ top }))).map(({ top }) => top);
    expect(tops(50, 20)).toEqual([20, 50]);
    expect(tops(10, 11, 12)).toEqual([10, 17, 24]);
    expect(tops(100, 100, 99)).toEqual([86, 93, 100]);
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { formatCount, formatFrequency, formatPeriod, formatVacancies } from './format';
import { open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();

const PROFESSIONS = '/api/market/professions';
const JUNIOR = '/api/market/analytics?profession=frontend&level=JUNIOR';
const TRAINEE_2020 = '/api/market/analytics?profession=frontend&level=TRAINEE&year=2020';

const COMBINATIONS = '/api/market/combinations?profession=frontend&level=JUNIOR&skills=';

const SKILLS = {
  angular: { key: 'angular', name: 'Angular' },
  css: { key: 'css', name: 'CSS' },
  git: { key: 'git', name: 'Git' },
  javascript: { key: 'javascript', name: 'JavaScript' },
  nodejs: { key: 'nodejs', name: 'Node.js' },
  sass: { key: 'sass', name: 'Sass' },
};

const skillSet = (skills: object[], changes: object = {}) => ({
  status: 200,
  body: { sampleSize: 1086, minSampleSize: 30, skills, vacancyCount: 334, share: 334 / 1086, companions: [], ...changes },
});

/** Рядок рейтингу в активній вкладці. */
const row = async (name: string) =>
  within((await screen.findByRole('button', { name })).closest('li')!);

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
    pairs: [
      { skills: [SKILLS.javascript, SKILLS.css], vacancyCount: 694, share: 694 / 1086 },
      { skills: [SKILLS.css, SKILLS.sass], vacancyCount: 334, share: 334 / 1086 },
    ],
    triples: [
      { skills: [SKILLS.javascript, SKILLS.css, SKILLS.git], vacancyCount: 382, share: 382 / 1086 },
    ],
    ...changes,
  },
});
const EMPTY = sample({ sampleSize: 0, sources: [], period: null, skills: [], pairs: [], triples: [] });

beforeEach(() => {
  replies[PROFESSIONS] = {
    status: 200,
    body: {
      professions: [
        { key: 'frontend', name: 'Frontend', levels: ['TRAINEE', 'JUNIOR'], years: [2023, 2020], skills: Object.values(SKILLS) },
      ],
    },
  };
  replies[JUNIOR] = sample();
});

describe('сторінка аналітики', () => {
  it('показує гостю вибірку, джерело, період і частоти', async () => {
    open('/analytics');
    const javascript = await row('JavaScript');
    expect(javascript.getByText('80,9%')).toBeDefined();
    expect(javascript.getByText('879 вакансій')).toBeDefined();
    expect(screen.getByText(/· Djinni · січень 2020 – вересень 2023/)).toBeDefined();
    expect(screen.getByText('Frontend · Junior · 2 технології')).toBeDefined();
    expect(screen.queryByText('Недостатня вибірка')).toBeNull();
  });

  it('застосовує фільтри, зберігає їх в адресі та скидає', async () => {
    replies['/api/market/analytics?profession=frontend&level=TRAINEE'] = sample();
    replies[TRAINEE_2020] = sample({ sampleSize: 29 });
    const router = open('/analytics');

    await userEvent.selectOptions(await screen.findByLabelText('Рівень'), 'TRAINEE');
    await userEvent.selectOptions(screen.getByLabelText('Період'), '2020');
    expect(await screen.findByText('Недостатня вибірка')).toBeDefined();
    expect(router.state.location.search).toBe('?level=TRAINEE&year=2020');

    await userEvent.click(screen.getByRole('button', { name: 'Скинути' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.getByLabelText<HTMLSelectElement>('Рівень').value).toBe('JUNIOR');
  });

  it('відновлює фільтри з адреси, а некоректні ігнорує', async () => {
    replies[TRAINEE_2020] = sample({ sampleSize: 30 });
    open('/analytics?profession=unknown&level=TRAINEE&year=2020');
    await screen.findByRole('button', { name: 'JavaScript' });
    expect(screen.getByLabelText<HTMLSelectElement>('Період').value).toBe('2020');
    expect(screen.queryByText('Недостатня вибірка')).toBeNull();
  });

  it('пояснює порожню вибірку та пропонує скинути фільтри', async () => {
    replies[TRAINEE_2020] = EMPTY;
    open('/analytics?level=TRAINEE&year=2020');
    await screen.findByRole('heading', { name: 'Немає вакансій за вибраними параметрами' });
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Дослідіть технології' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Скинути фільтри' }));
    expect(await screen.findByRole('button', { name: 'JavaScript' })).toBeDefined();
  });

  it('показує помилку й завантажує дані після повтору', async () => {
    replies[JUNIOR] = 'offline';
    open('/analytics');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[JUNIOR] = sample();
    await userEvent.click(retry);
    expect(await screen.findByRole('button', { name: 'JavaScript' })).toBeDefined();
  });

  it('повідомляє, що дані ще не завантажено', async () => {
    replies[PROFESSIONS] = { status: 200, body: { professions: [] } };
    open('/analytics');
    expect(await screen.findByRole('heading', { name: 'Даних ще немає' })).toBeDefined();
  });
});

describe('комбінації технологій', () => {
  const search = () => screen.findByRole('combobox', { name: 'Пошук технологій' });

  it('до вибору технологій не показує результату й супутніх і не робить запиту', async () => {
    open('/analytics');
    await row('JavaScript');
    expect(screen.queryByRole('heading', { name: 'Супутні технології' })).toBeNull();
    expect(screen.queryByText('Частота згадування', { selector: 'p' })).toBeNull();
    expect(fetchMock.mock.calls.some(([path]) => String(path).includes('combinations'))).toBe(false);
  });

  it('перемикає вкладки мишею та стрілками, а рядок відкриває набір у пошуку', async () => {
    replies[`${COMBINATIONS}javascript%2Ccss%2Cgit`] = skillSet([], { vacancyCount: 382, share: 382 / 1086 });
    const router = open('/analytics');
    await row('JavaScript');
    await userEvent.click(screen.getByRole('tab', { name: 'Пари' }));
    expect((await row('CSS + Sass')).getByText('30,8%')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'JavaScript' })).toBeNull();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Трійки', selected: true }));

    await userEvent.click(screen.getByRole('button', { name: 'JavaScript + CSS + Git' }));
    expect(router.state.location.search).toBe('?skills=javascript%2Ccss%2Cgit');
    const panel = within(screen.getByRole('region', { name: 'Дослідіть технології' }));
    expect(await panel.findByText('35,2%')).toBeDefined();
    expect(panel.getByText('382')).toBeDefined();
    expect(panel.getByText('Спільна частота')).toBeDefined();
  });

  it('розрізняє Support і Confidence: Sass завжди з CSS, але не в усіх вакансіях', async () => {
    replies[`${COMBINATIONS}sass`] = skillSet([SKILLS.sass], {
      companions: [{ ...SKILLS.css, vacancyCount: 334, confidence: 1, share: 783 / 1086 }],
    });
    open('/analytics?skills=sass');
    const companions = within(await screen.findByRole('region', { name: 'Супутні технології' }));
    expect(companions.getByText('Серед 334 вакансій, де згадано Sass')).toBeDefined();
    expect(companions.getByText('100%')).toBeDefined();
    expect(companions.getByText('72,1%')).toBeDefined();
    const panel = within(screen.getByRole('region', { name: 'Дослідіть технології' }));
    expect(panel.getByText('30,8%')).toBeDefined();
  });

  it('шукає та вибирає з клавіатури, прибирає вибране й не скидає його з фільтрами', async () => {
    replies[`${COMBINATIONS}nodejs`] = skillSet([SKILLS.nodejs]);
    replies[`${COMBINATIONS}nodejs%2Cangular`] = skillSet([SKILLS.nodejs, SKILLS.angular]);
    const router = open('/analytics?level=JUNIOR');
    const input = await search();

    await userEvent.type(input, 'nodejs{Enter}');
    expect(router.state.location.search).toBe('?level=JUNIOR&skills=nodejs');
    await userEvent.click(input);
    expect(screen.queryByRole('option', { name: 'Node.js' })).toBeNull();
    await userEvent.keyboard('{ArrowDown}');
    const option = screen.getByRole('option', { name: 'Angular' });
    expect(input.getAttribute('aria-activedescendant')).toBe(option.id);
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.search).toBe('?level=JUNIOR&skills=nodejs%2Cangular');

    await userEvent.click(screen.getByRole('button', { name: 'Скинути' }));
    expect(router.state.location.search).toBe('?skills=nodejs%2Cangular');
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Node.js' }));
    expect(router.state.location.search).toBe('?skills=angular');
    expect(document.activeElement).toBe(input);
    await userEvent.click(screen.getByRole('button', { name: 'Очистити' }));
    expect(router.state.location.search).toBe('');
  });

  it('повідомляє, що технології немає, а Escape закриває перелік', async () => {
    open('/analytics');
    const input = await search();
    await userEvent.type(input, 'cobol');
    expect(screen.getByText('Такої технології у вибірці немає')).toBeDefined();
    await userEvent.keyboard('{Enter}{Escape}');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Вибрані технології' })).toBeNull();
  });

  it('пояснює набір без збігів і не показує супутніх', async () => {
    replies[`${COMBINATIONS}angular%2Cgit`] = skillSet([], { vacancyCount: 0, share: 0 });
    open('/analytics?skills=angular,unknown,git');
    expect(await screen.findByText(/не згадано разом у жодній вакансії/)).toBeDefined();
    expect(screen.queryByText('Супутні технології')).toBeNull();
    expect(screen.queryByText(/менше 30/)).toBeNull();
  });

  it('попереджає, якщо набір трапляється рідко', async () => {
    replies[`${COMBINATIONS}angular`] = skillSet([], {
      vacancyCount: 3,
      share: 3 / 1086,
      companions: [{ ...SKILLS.git, vacancyCount: 1, confidence: 1 / 3, share: 0.44 }],
    });
    open('/analytics?skills=angular');
    expect(await screen.findByText(/Таких вакансій менше 30/)).toBeDefined();
    expect(screen.getByText('0,3%')).toBeDefined();
    expect(screen.queryByText('Недостатня вибірка')).toBeNull();
  });

  it('помилка набору не ховає рейтинг і дає повторити', async () => {
    replies[`${COMBINATIONS}git`] = 'offline';
    open('/analytics?skills=git');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(await screen.findByRole('button', { name: 'JavaScript' })).toBeDefined();
    replies[`${COMBINATIONS}git`] = skillSet([SKILLS.git]);
    await userEvent.click(retry);
    expect(await screen.findByText('30,8%', { selector: 'strong' })).toBeDefined();
  });

  it('довгий рейтинг розгортається, а нова вкладка знову коротка', async () => {
    const skills = Array.from({ length: 7 }, (_, i) => ({ key: `s${i}`, name: `Навичка ${i}`, vacancyCount: 100 - i, share: 0.1 }));
    const pairs = skills.slice(1).map((skill) => ({ skills: [skills[0], skill], vacancyCount: 9, share: 0.1 }));
    replies[JUNIOR] = sample({ skills, pairs, triples: [] });
    open('/analytics');
    await row('Навичка 4');
    expect(screen.queryByRole('button', { name: 'Навичка 5' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Показати більше' }));
    expect(screen.getByRole('button', { name: 'Навичка 6' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Згорнути' })).toBeDefined();

    await userEvent.click(screen.getByRole('tab', { name: 'Пари' }));
    expect(screen.queryByRole('button', { name: 'Навичка 0 + Навичка 6' })).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Трійки' }));
    expect(screen.getByText(/немає комбінацій, які повторюються/)).toBeDefined();
  });
});

describe('вибір професії', () => {
  beforeEach(() => {
    const levels = ['JUNIOR'];
    replies[PROFESSIONS] = {
      status: 200,
      body: {
        professions: [
          { key: 'frontend', name: 'Frontend', levels, years: [], skills: Object.values(SKILLS) },
          { key: 'data-analyst', name: 'Data Analyst', levels, years: [], skills: [] },
        ],
      },
    };
    replies['/api/market/analytics?profession=data-analyst&level=JUNIOR'] = sample();
  });
  const field = () => screen.findByRole<HTMLInputElement>('combobox', { name: 'Професія' });

  it('шукає за назвою та вибирає одну професію', async () => {
    const router = open('/analytics');
    const input = await field();
    expect(input.value).toBe('Frontend');
    await userEvent.click(input);
    const list = within(screen.getByRole('listbox', { name: 'Професія' }));
    expect(list.getAllByRole('option')).toHaveLength(2);
    await userEvent.keyboard('data');
    expect(list.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Data Analyst']);
    await userEvent.click(screen.getByRole('option', { name: 'Data Analyst' }));
    expect(router.state.location.search).toBe('?profession=data-analyst');
    expect(input.value).toBe('Data Analyst');
    expect(await screen.findByText(/Data Analyst · Junior/)).toBeDefined();
  });

  it('незавершене введення повертає поточну професію', async () => {
    const router = open('/analytics');
    const input = await field();
    await userEvent.click(input);
    await userEvent.keyboard('cobol{Enter}');
    expect(screen.getByText('Такої професії немає')).toBeDefined();
    await userEvent.tab();
    expect(input.value).toBe('Frontend');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(router.state.location.search).toBe('');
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

  it('показує десяті й не округлює рідкісне до 0%, а неповне — до 100%', () => {
    expect([0, 0.0001, 0.2274, 0.9999, 1].map(formatFrequency)).toEqual([
      '0%',
      '<0,1%',
      '22,7%',
      '>99,9%',
      '100%',
    ]);
  });

  it('не повторює місяць для періоду в один місяць', () => {
    expect(formatPeriod({ from: '2022-05', to: '2022-05' })).toBe('травень 2022');
  });
});

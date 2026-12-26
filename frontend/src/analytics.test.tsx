import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { formatCount, formatFrequency, formatPeriod, formatVacancies } from './format';
import { errorReply, open, setupApi } from './testing';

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
const PROFILES = ['TRAINEE', 'JUNIOR'].map((level) => ({ level, skills: ['css', 'javascript'] }));
const EMPTY = sample({ sampleSize: 0, sources: [], period: null, skills: [], pairs: [], triples: [] });

beforeEach(() => {
  replies[PROFESSIONS] = {
    status: 200,
    body: {
      professions: [
        { key: 'frontend', name: 'Frontend', levels: ['TRAINEE', 'JUNIOR'], years: [2023, 2020], skills: Object.values(SKILLS), profiles: PROFILES },
      ],
    },
  };
  replies[JUNIOR] = sample();
});

describe('сторінка аналітики', () => {
  it('показує гостю вибірку, джерело, період і частоти', async () => {
    open('/analytics');
    const javascript = await row('JavaScript');
    expect(javascript.getByText('81%')).toBeDefined();
    expect(javascript.getByText('879 вакансій')).toBeDefined();
    expect(screen.getByText(/Djinni, січень 2020 – вересень 2023/)).toBeDefined();
    expect(screen.getByRole('status').textContent).toMatch(/1.086 вакансій/);
    expect(screen.getByText('2 технології')).toBeDefined();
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
  const COMBINATIONS_VIEW = '/analytics?view=combinations';
  const search = () => screen.findByRole('combobox', { name: 'Пошук технологій' });

  it('до вибору технологій не показує результату й супутніх і не робить запиту', async () => {
    open(COMBINATIONS_VIEW);
    await screen.findByText('Часто згадують разом');
    expect(screen.queryByRole('heading', { name: 'Супутні технології' })).toBeNull();
    expect(screen.queryByText(/^(Спільна частота|Частота згадування)$/)).toBeNull();
    expect(fetchMock.mock.calls.some(([path]) => String(path).includes('combinations'))).toBe(false);
  });

  it('пропонує готову комбінацію для початку, а після вибору ховає пропозиції', async () => {
    replies[`${COMBINATIONS}css%2Csass`] = skillSet([SKILLS.css, SKILLS.sass]);
    const router = open(COMBINATIONS_VIEW);
    await userEvent.click(await screen.findByRole('button', { name: 'Дослідити CSS + Sass' }));
    expect(router.state.location.search).toBe('?view=combinations&skills=css%2Csass');
    expect(await screen.findByText('Спільна частота')).toBeDefined();
    expect(screen.queryByText('Часто згадують разом')).toBeNull();
  });

  it('перемикає рейтинги мишею та стрілками, а картка відкриває набір в аналізі комбінацій', async () => {
    replies[`${COMBINATIONS}javascript%2Ccss%2Cgit`] = skillSet([], { vacancyCount: 382, share: 382 / 1086 });
    const router = open('/analytics');
    await row('JavaScript');
    await userEvent.click(screen.getByRole('tab', { name: 'Пари' }));
    expect((await row('CSS + Sass')).getByText('31%')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'JavaScript' })).toBeNull();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Трійки', selected: true }));

    await userEvent.click(screen.getByRole('button', { name: 'JavaScript + CSS + Git' }));
    expect(router.state.location.search).toBe('?skills=javascript%2Ccss%2Cgit&view=combinations');
    const tab = screen.getByRole('tab', { name: 'Аналіз комбінацій', selected: true });
    expect(document.activeElement).toBe(tab);
    expect(await screen.findByText('35%')).toBeDefined();
    expect(screen.getByText(/382 із 1.086/)).toBeDefined();
    expect(screen.getByText('Спільна частота')).toBeDefined();

    // Вибір не губиться, коли повертаємося до огляду.
    await userEvent.click(screen.getByRole('tab', { name: 'Огляд ринку' }));
    expect(await screen.findByRole('button', { name: 'JavaScript' })).toBeDefined();
    expect(router.state.location.search).toBe('?skills=javascript%2Ccss%2Cgit');
  });

  it('розрізняє Support і Confidence: Sass завжди з CSS, але не в усіх вакансіях', async () => {
    replies[`${COMBINATIONS}sass`] = skillSet([SKILLS.sass], {
      companions: [{ ...SKILLS.css, vacancyCount: 334, confidence: 1, share: 783 / 1086 }],
    });
    open(`${COMBINATIONS_VIEW}&skills=sass`);
    const companions = within(await screen.findByRole('region', { name: 'Супутні технології' }));
    expect(companions.getByText('100%')).toBeDefined();
    expect(companions.getByText('У загальній вибірці: 72%')).toBeDefined();
    expect(screen.getByText('31%')).toBeDefined();
    expect(screen.getByText(/Вакансій, де згадано Sass/)).toBeDefined();
  });

  it('шукає та вибирає з клавіатури, прибирає вибране й не скидає його з фільтрами', async () => {
    replies[`${COMBINATIONS}nodejs`] = skillSet([SKILLS.nodejs]);
    replies[`${COMBINATIONS}nodejs%2Cangular`] = skillSet([SKILLS.nodejs, SKILLS.angular]);
    const router = open(`${COMBINATIONS_VIEW}&level=JUNIOR`);
    const input = await search();

    await userEvent.type(input, 'nodejs{Enter}');
    expect(router.state.location.search).toBe('?view=combinations&level=JUNIOR&skills=nodejs');
    await userEvent.click(input);
    expect(screen.queryByRole('option', { name: 'Node.js' })).toBeNull();
    await userEvent.keyboard('{ArrowDown}');
    const option = screen.getByRole('option', { name: 'Angular' });
    expect(input.getAttribute('aria-activedescendant')).toBe(option.id);
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.search).toBe('?view=combinations&level=JUNIOR&skills=nodejs%2Cangular');

    await userEvent.click(screen.getByRole('button', { name: 'Скинути' }));
    expect(router.state.location.search).toBe('?view=combinations&skills=nodejs%2Cangular');
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Node.js' }));
    expect(router.state.location.search).toBe('?view=combinations&skills=angular');
    expect(document.activeElement).toBe(input);
    await userEvent.click(screen.getByRole('button', { name: 'Очистити' }));
    expect(router.state.location.search).toBe('?view=combinations');
  });

  it('повідомляє, що технології немає, а Escape закриває перелік', async () => {
    open(COMBINATIONS_VIEW);
    const input = await search();
    await userEvent.type(input, 'cobol');
    expect(screen.getByText('Такої технології у вибірці немає')).toBeDefined();
    await userEvent.keyboard('{Enter}{Escape}');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Вибрані технології' })).toBeNull();
  });

  it('пояснює набір без збігів і не показує супутніх', async () => {
    replies[`${COMBINATIONS}angular%2Cgit`] = skillSet([], { vacancyCount: 0, share: 0 });
    open(`${COMBINATIONS_VIEW}&skills=angular,unknown,git`);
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
    open(`${COMBINATIONS_VIEW}&skills=angular`);
    expect(await screen.findByText(/Таких вакансій менше 30/)).toBeDefined();
    expect(screen.getByText('<1%')).toBeDefined();
    expect(screen.queryByText('Недостатня вибірка')).toBeNull();
  });

  it('помилка набору не ховає пошук і дає повторити', async () => {
    replies[`${COMBINATIONS}git`] = 'offline';
    open(`${COMBINATIONS_VIEW}&skills=git`);
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(await search()).toBeDefined();
    replies[`${COMBINATIONS}git`] = skillSet([SKILLS.git]);
    await userEvent.click(retry);
    expect(await screen.findByText('31%', { selector: 'strong' })).toBeDefined();
  });

  it('довгий рейтинг розгортається, а нова вкладка знову коротка', async () => {
    const skills = Array.from({ length: 12 }, (_, i) => ({ key: `s${i}`, name: `Навичка ${i}`, vacancyCount: 100 - i, share: 0.1 }));
    const pairs = skills.slice(1).map((skill) => ({ skills: [skills[0], skill], vacancyCount: 9, share: 0.1 }));
    replies[JUNIOR] = sample({ skills, pairs, triples: [] });
    open('/analytics');
    await row('Навичка 7');
    expect(screen.queryByRole('button', { name: 'Навичка 8' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Показати більше' }));
    expect(screen.getByRole('button', { name: 'Навичка 11' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Згорнути' })).toBeDefined();

    await userEvent.click(screen.getByRole('tab', { name: 'Пари' }));
    expect(screen.queryByRole('button', { name: 'Навичка 0 + Навичка 11' })).toBeNull();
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
          { key: 'frontend', name: 'Frontend', levels, years: [], skills: Object.values(SKILLS), profiles: [] },
          { key: 'data-analyst', name: 'Data Analyst', levels, years: [], skills: [], profiles: [] },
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
    await row('JavaScript');
    expect(fetchMock.mock.calls.some(([path]) => String(path).includes('data-analyst'))).toBe(true);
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

describe('кнопка цілі', () => {
  const GOAL = '/api/career/goal';
  const frontend = { key: 'frontend', name: 'Frontend' };
  const profile = (level: string) => ({ profession: frontend, level, skills: [], topicCount: 10 });
  const goal = (level: string) => ({
    status: 200,
    body: { goal: { ...profile(level), selectedAt: '2026-12-20T10:00:00.000Z', initialTopics: [] } },
  });
  const saved = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT');
  const offer = (profiles: object[]) => {
    replies[PROFESSIONS] = {
      status: 200,
      body: { professions: [{ ...frontend, levels: ['TRAINEE', 'JUNIOR'], years: [], skills: [], profiles }] },
    };
  };
  const inFilters = () => within(screen.getByRole('region', { name: 'Фільтри аналітики' }));

  beforeEach(() => {
    replies['/api/auth/me'] = {
      status: 200,
      body: { user: { id: 1, email: 'user@example.com', role: 'USER', name: null, avatarUrl: null } },
    };
    replies[GOAL] = { status: 200, body: { goal: null } };
    replies['/api/market/analytics?profession=frontend&level=TRAINEE'] = sample();
  });

  it('без цілі зберігає вибраний профіль одним натисканням', async () => {
    replies[`PUT ${GOAL}`] = goal('JUNIOR');
    open('/analytics');
    await userEvent.click(await screen.findByRole('button', { name: 'Обрати як ціль' }));
    const myDevelopment = await inFilters().findByRole('link', { name: 'Мій розвиток' });
    expect(myDevelopment.getAttribute('href')).toBe('/goal');
    expect(document.activeElement).toBe(myDevelopment);
    expect(saved()[0]![1]!.body).toBe(JSON.stringify({ profession: 'frontend', level: 'JUNIOR' }));
  });

  it('для поточної цілі веде до розвитку, а для іншого рівня пропонує змінити', async () => {
    replies[GOAL] = goal('JUNIOR');
    open('/analytics');
    await row('JavaScript');
    expect(await inFilters().findByRole('link', { name: 'Мій розвиток' })).toBeDefined();
    await userEvent.selectOptions(screen.getByLabelText('Рівень'), 'TRAINEE');
    expect(inFilters().getByRole('button', { name: 'Змінити ціль' })).toBeDefined();
    expect(inFilters().queryByRole('link', { name: 'Мій розвиток' })).toBeNull();
  });

  it('змінює іншу активну ціль лише після підтвердження', async () => {
    replies[GOAL] = goal('TRAINEE');
    replies[`PUT ${GOAL}`] = goal('JUNIOR');
    open('/analytics');
    await userEvent.click(await screen.findByRole('button', { name: 'Змінити ціль' }));
    expect(screen.getByText('Змінити ціль з «Frontend Trainee» на «Frontend Junior»?')).toBeDefined();
    expect(screen.getByText(/Поточна ціль перейде до попередніх/)).toBeDefined();
    const cancel = screen.getByRole('button', { name: 'Скасувати' });
    expect(document.activeElement).toBe(cancel);
    await userEvent.click(cancel);
    expect(saved()).toHaveLength(0);
    const change = screen.getByRole('button', { name: 'Змінити ціль' });
    expect(document.activeElement).toBe(change);

    await userEvent.click(change);
    await userEvent.click(screen.getByRole('button', { name: 'Так, змінити' }));
    expect(await inFilters().findByRole('link', { name: 'Мій розвиток' })).toBeDefined();
    expect(saved()).toHaveLength(1);
  });

  it('зміна фільтра скасовує підтвердження для попереднього профілю', async () => {
    replies[GOAL] = { status: 200, body: { goal: { ...profile('JUNIOR'), profession: { key: 'qa', name: 'QA' } } } };
    open('/analytics');
    await userEvent.click(await screen.findByRole('button', { name: 'Змінити ціль' }));
    await userEvent.selectOptions(screen.getByLabelText('Рівень'), 'TRAINEE');
    expect(screen.queryByRole('button', { name: 'Так, змінити' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Змінити ціль' })).toBeDefined();
  });

  it('показує помилку збереження й лишає кнопку', async () => {
    replies[`PUT ${GOAL}`] = errorReply(404, 'PROFILE_NOT_FOUND', 'Цей профіль недоступний для вибору');
    open('/analytics');
    await userEvent.click(await screen.findByRole('button', { name: 'Обрати як ціль' }));
    expect((await screen.findByRole('alert')).textContent).toContain('недоступний для вибору');
    expect(screen.getByRole('button', { name: 'Обрати як ціль' })).toBeDefined();
  });

  it('не показує кнопки для недоступного профілю', async () => {
    offer(PROFILES.slice(0, 1));
    open('/analytics?level=TRAINEE');
    await screen.findByRole('button', { name: 'Обрати як ціль' });
    await userEvent.selectOptions(screen.getByLabelText('Рівень'), 'JUNIOR');
    expect(screen.queryByRole('button', { name: /ціль/ })).toBeNull();
  });

  describe('для гостя', () => {
    const REGISTER = '/api/auth/register';
    beforeEach(() => {
      replies['/api/auth/me'] = errorReply(401, 'UNAUTHENTICATED', 'Потрібно увійти');
    });

    it.each(['banner', 'main'])('зберігає вибір між входом і реєстрацією (%s)', async (area) => {
      const router = open('/analytics?level=TRAINEE');
      await userEvent.click(await screen.findByRole('link', { name: 'Обрати як ціль' }));
      const { state } = router.state.location;
      expect(state).toMatchObject({ from: { search: '?profession=frontend&level=TRAINEE' } });
      for (const [name, path] of [['Увійти', '/login'], ['Зареєструватися', '/register']] as const) {
        const links = await within(screen.getByRole(area)).findAllByRole('link', { name });
        await userEvent.click(links[0]!);
        expect(router.state.location).toMatchObject({ pathname: path, state });
      }
    });

    it('веде до реєстрації, а після неї повертає ті самі професію та рівень', async () => {
      replies[`POST ${REGISTER}`] = {
        status: 201,
        body: { user: { id: 1, email: 'user@example.com', role: 'USER', name: null, avatarUrl: null } },
      };
      const router = open('/analytics?level=TRAINEE&view=trends');
      const link = await screen.findByRole('link', { name: 'Обрати як ціль' });
      expect(fetchMock.mock.calls.some(([path]) => String(path).includes('career'))).toBe(false);
      await userEvent.click(link);
      expect(router.state.location.pathname).toBe('/register');

      await userEvent.type(await screen.findByLabelText('Електронна пошта'), 'user@example.com');
      await userEvent.type(screen.getByLabelText('Пароль'), 'long-password');
      const form = screen.getByRole('main');
      await userEvent.click(within(form).getByRole('button', { name: 'Зареєструватися' }));
      // Ціль лишається за користувачем: автоматично її не зберігаємо.
      expect(await screen.findByRole('button', { name: 'Обрати як ціль' })).toBeDefined();
      expect(router.state.location.search).toBe('?profession=frontend&level=TRAINEE');
      expect(saved()).toHaveLength(0);
    });

    it('не показує кнопки, якщо профілю немає', async () => {
      offer([]);
      open('/analytics');
      await row('JavaScript');
      expect(screen.queryByRole('link', { name: 'Обрати як ціль' })).toBeNull();
    });
  });
});

describe('доступне навчання', () => {
  const LEGEND = 'Доступне навчання в Skill-Gap';

  it('позначає в рейтингу лише навички вибраного профілю', async () => {
    open('/analytics');
    expect((await row('JavaScript')).getByText('Доступне навчання')).toBeDefined();
    expect((await row('Git')).queryByText('Доступне навчання')).toBeNull();
    expect(screen.getByText(LEGEND)).toBeDefined();
    await userEvent.click(screen.getByRole('tab', { name: 'Пари' }));
    expect(screen.queryByText(LEGEND)).toBeNull();
  });

  it('позначає супутні технології', async () => {
    replies[`${COMBINATIONS}sass`] = skillSet([SKILLS.sass], {
      companions: [SKILLS.css, SKILLS.git].map((skill) => ({ ...skill, vacancyCount: 100, confidence: 0.5, share: 0.5 })),
    });
    open('/analytics?view=combinations&skills=sass');
    const companions = within(await screen.findByRole('region', { name: 'Супутні технології' }));
    expect(companions.getByText(LEGEND)).toBeDefined();
    const [css, git] = companions.getAllByRole('listitem');
    expect(css!.textContent).toContain('Доступне навчання');
    expect(git!.textContent).not.toContain('Доступне навчання');
  });

  it('без опублікованого профілю пояснення немає', async () => {
    replies[PROFESSIONS] = {
      status: 200,
      body: { professions: [{ key: 'frontend', name: 'Frontend', levels: ['JUNIOR'], years: [], skills: [], profiles: [] }] },
    };
    open('/analytics');
    await row('JavaScript');
    expect(screen.queryByText(LEGEND)).toBeNull();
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

  it('показує цілі відсотки й не округлює рідкісне до 0%, а неповне — до 100%', () => {
    expect([0, 0.0049, 0.005, 0.2274, 0.746, 0.995, 1].map(formatFrequency)).toEqual([
      '0%',
      '<1%',
      '1%',
      '23%',
      '75%',
      '>99%',
      '100%',
    ]);
  });

  it('не повторює місяць для періоду в один місяць', () => {
    expect(formatPeriod({ from: '2022-05', to: '2022-05' })).toBe('травень 2022');
  });
});

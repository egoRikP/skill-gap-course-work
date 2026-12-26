import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const GOAL = '/api/career/goal';
const ROADMAP = '/api/career/roadmap';
const SKILL_GAP = '/api/career/skill-gap';
const ATTEMPTS = '/api/diagnostics/attempts';
const START = '/api/diagnostics/start-check';
const ok = (body: unknown) => ({ status: 200, body });
const TARGET = { profession: { key: 'frontend', name: 'Frontend' }, level: 'JUNIOR' };

const LEVELS: Record<string, number | null> = { forms: null, css: 1, js: 0, grid: null, html: 5 };
const NAMES: Record<string, string> = {
  forms: 'Форми',
  css: 'Стилі',
  js: 'Скрипти',
  grid: 'Сітки',
  html: 'Основи',
};
const SAMPLE = {
  size: 1086,
  minSize: 30,
  sources: ['djinni-recruitment-english'],
  period: { from: '2020-01', to: '2023-09' },
};
const setLevels = (levels: Record<string, number | null>, changes: object = {}) => {
  const topics = Object.entries(levels).map(([key, confirmedLevel]) => ({
    key,
    name: NAMES[key],
    skill: 'HTML',
    skillKey: 'html',
    requiredLevel: 4,
    confirmedLevel,
    gap: confirmedLevel === null ? null : Math.max(0, 4 - confirmedLevel),
    priority: 0.5,
    potential: confirmedLevel === null ? 0.2 : 0.1,
  }));
  const assessed = topics.some(({ gap }) => gap !== null);
  replies[SKILL_GAP] = ok({
    skillGap: {
      ...TARGET,
      coverage: assessed ? 0.68 : 0,
      confirmedMatch: assessed ? 0.41 : 0,
      sample: SAMPLE,
      skills: [{ key: 'html', name: 'HTML', marketShare: 0.646 }],
      topics,
      ...changes,
    },
  });
};
const step = (key: string, changes: object = {}) => ({
  topic: { key, name: NAMES[key], skill: 'HTML' },
  type: LEVELS[key] === null ? 'DIAGNOSTIC' : 'LEARNING',
  status: 'PENDING',
  targetLevel: 4,
  confirmedLevel: LEVELS[key],
  signal: null,
  deferredBy: null,
  prerequisites: [],
  priority: 0.5,
  position: 1,
  completedAt: null,
  ...changes,
});
const roadmap = (changes: object = {}) =>
  ok({
    roadmap: {
      ...TARGET,
      status: 'ACTIVE',
      canGenerate: true,
      startCheck: null,
      steps: [
        step('forms'),
        step('css', { prerequisites: ['Форми'] }),
        step('grid'),
        step('js'),
        step('html', {
          status: 'COMPLETED',
          position: null,
          completedAt: '2026-12-20T10:00:00.000Z',
        }),
      ],
      ...changes,
    },
  });
const setNoRoadmap = (canGenerate: boolean, startCheck: object | null = null) => {
  replies[ROADMAP] = roadmap({ status: 'NOT_GENERATED', canGenerate, startCheck, steps: [] });
};
const setActive = (key: string) => {
  replies[`${ATTEMPTS}/active`] = ok({
    attempt: {
      id: 7,
      topic: { key, name: NAMES[key] },
      answeredCount: 1,
      question: { id: 1, format: 'SINGLE', prompt: 'Питання', options: [] },
    },
  });
};
const started = () =>
  fetchMock.mock.calls
    .filter(([path, init]) => String(path) === ATTEMPTS && init?.method === 'POST')
    .map(([, init]) => String(init!.body));

const current = async (title: string) => within(await screen.findByRole('region', { name: title }));
/** Підсумок знань: підписи з кількістю тем. */
const knowledge = async () =>
  within((await screen.findByRole('heading', { name: /^(Відповідність цілі|Мої знання)$/ })).closest('section')!)
    .getAllByRole('list')[0]!
    .textContent!.replace(/\s+/g, ' ');
const map = async () => within(await screen.findByRole('region', { name: 'Персональна дорожня карта' }));
/** Рядки першої вкладки. */
const rows = async () =>
  within((await map()).getAllByRole('list')[0]!)
    .getAllByRole('listitem')
    .map((item) => item.textContent);

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  setLevels(LEVELS);
  replies[GOAL] = ok({
    goal: {
      ...TARGET,
      selectedAt: '2026-12-20T10:00:00.000Z',
      topicCount: 5,
      initialTopics: [],
    },
  });
  replies[ROADMAP] = roadmap();
  replies[`${ATTEMPTS}/active`] = ok({ attempt: null });
});

describe('ціль і прогрес', () => {
  it('показує ціль, відповідність і скільки тем вчити й перевірити', async () => {
    open('/goal');
    await screen.findByRole('heading', { level: 1, name: 'Мій розвиток' });
    const goal = await current('Frontend Junior');
    expect(await goal.findByText(/^41\s?%$/)).toBeDefined();
    expect(await knowledge()).toBe('Підтверджено 1Вивчити 2Перевірити 2');
    expect(screen.getByRole('tab', { name: 'Підтверджено 1' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Опрацювати 4' })).toBeDefined();
  });

  it('пояснює, чим відсоток відрізняється від кількості підтверджених тем', async () => {
    open('/goal');
    const button = await screen.findByRole('button', { name: 'Що означає відсоток' });
    const hint = screen.getByText(/частково досягнуті рівні/);
    expect(hint.className).toContain('hidden');
    await userEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(hint.className).not.toContain('hidden');
  });

  it('зважене покриття показує лише в друкованому звіті', async () => {
    open('/goal');
    expect((await screen.findByText(/68\s?%/)).className).toContain('hidden');
  });

  it('без жодної оцінки не показує 0 % як результат', async () => {
    setLevels({ forms: null, grid: null });
    setNoRoadmap(false);
    open('/goal');
    // Без карти неоцінене не видаємо за прогалини.
    expect(await knowledge()).toBe('Підтверджено 0Перевірити 2');
    expect(screen.queryByText(/Відповідність цілі/)).toBeNull();
    expect(screen.queryByText(/^0\s?%$/)).toBeNull();
    expect(screen.queryByText(/Ваш рівень: 0/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Звіт' })).toBeNull();
  });

  it('друкує звіт', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    open('/goal');
    await userEvent.click(await screen.findByRole('button', { name: 'Звіт' }));
    expect(print).toHaveBeenCalledOnce();
  });

  it('помилка не ховає ціль і дає повторити', async () => {
    replies[ROADMAP] = errorReply(500, 'INTERNAL_ERROR', 'Помилка');
    open('/goal');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(screen.getByRole('heading', { name: 'Frontend Junior' })).toBeDefined();
    replies[ROADMAP] = roadmap();
    await userEvent.click(retry);
    expect(await map()).toBeDefined();
  });
});

describe('технології цілі', () => {
  const skills = async () =>
    within(await screen.findByRole('region', { name: 'Попит на технології' }));

  it('показує три технології, а решту — на вимогу й у друці', async () => {
    setLevels(LEVELS, {
      skills: [1, 2, 3, 4].map((n) => ({ key: `s${n}`, name: `T${n}`, marketShare: 0.5 })),
    });
    open('/goal');
    const block = await skills();
    const last = block.getAllByRole('listitem')[3]!;
    expect(last.className).toContain('hidden print:grid');
    await userEvent.click(block.getByRole('button', { name: 'Усі 4 технології' }));
    expect(last.className).not.toContain('hidden');
    expect(block.getByRole('button', { name: 'Згорнути' })).toBeDefined();
  });

  it('показує частоту, і завжди видиму вибірку профілю', async () => {
    open('/goal');
    const block = await skills();
    const row = block.getByRole('listitem');
    expect(row.textContent).toMatch(/65\s?%/);
    const sample = block.getByText(/^1.086 вакансій, Djinni, січень 2020 – вересень 2023$/);
    expect(sample.closest('.hidden')).toBeNull();
    expect(block.queryByText(/нестабільні/)).toBeNull();
  });

  it('відкриває аналітику технології з фільтрами цілі', async () => {
    open('/goal');
    const link = (await skills()).getByRole('link', { name: 'HTML: аналітика вакансій' });
    expect(link.getAttribute('href')).toBe(
      '/analytics?profession=frontend&level=JUNIOR&view=combinations&skills=html',
    );
  });

  it('невідому частоту не показує як 0 %', async () => {
    setLevels(LEVELS, {
      sample: { ...SAMPLE, size: 0, sources: [], period: null },
      skills: [{ key: 'html', name: 'HTML', marketShare: null }],
    });
    open('/goal');
    const block = await skills();
    expect(block.getByRole('listitem').textContent).toContain('—');
    expect(block.queryByText(/%/)).toBeNull();
    expect(block.getByText(/частоти невідомі/)).toBeDefined();
  });

  it('попереджає про малу вибірку', async () => {
    setLevels(LEVELS, { sample: { ...SAMPLE, size: 12 } });
    open('/goal');
    expect((await skills()).getByText(/Вакансій менше 30/)).toBeDefined();
  });
});

describe('карти ще немає', () => {
  it('пропонує стартову перевірку з темами, яких ще не оцінено', async () => {
    setNoRoadmap(false);
    replies[`POST ${START}`] = ok({ startCheck: { question: {} } });
    const router = open('/goal');
    const panel = await current('Стартова перевірка');
    expect(panel.getAllByRole('checkbox')).toHaveLength(2);
    expect(panel.queryByRole('button', { name: /Сформувати/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Персональна дорожня карта' })).toBeNull();
    await userEvent.click(panel.getByRole('checkbox', { name: 'Сітки' }));
    await userEvent.click(panel.getByRole('button', { name: 'Почати перевірку' }));
    expect(router.state.location.pathname).toBe('/goal/start-check');
    const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!;
    expect(init!.body).toBe(JSON.stringify({ studied: ['grid'] }));
  });

  it('якщо не вивчено жодної теми, одразу показує карту', async () => {
    setNoRoadmap(false);
    replies[`POST ${START}`] = ok({ startCheck: { question: null } });
    const router = open('/goal');
    const panel = await current('Стартова перевірка');
    await userEvent.click(panel.getByRole('button', { name: 'Позначити всі' }));
    expect(panel.getByRole('button', { name: 'Почати перевірку' })).toBeDefined();
    await userEvent.click(panel.getByRole('button', { name: 'Зняти всі позначки' }));
    replies[ROADMAP] = roadmap();
    await userEvent.click(panel.getByRole('button', { name: 'Показати дорожню карту' }));
    const section = await screen.findByRole('region', { name: 'Персональна дорожня карта' });
    await waitFor(() => expect(document.activeElement).toBe(section));
    expect(router.state.location.state).toBeNull();
  });

  it('маючи підтверджені рівні, карту можна сформувати й без неї', async () => {
    setNoRoadmap(true);
    replies[`POST ${ROADMAP}`] = 'offline';
    open('/goal');
    const panel = await current('Стартова перевірка');
    const button = panel.getByRole<HTMLButtonElement>('button', {
      name: 'Сформувати карту без перевірки',
    });
    await userEvent.click(button);
    expect(await panel.findByRole('alert')).toBeDefined();
    expect(button.disabled).toBe(false);

    expect(await knowledge()).toBe('Підтверджено 1Вивчити 2Перевірити 2');
    replies[`POST ${ROADMAP}`] = roadmap();
    await userEvent.click(button);
    const section = await screen.findByRole('region', { name: 'Персональна дорожня карта' });
    expect(await knowledge()).toBe('Підтверджено 1Вивчити 2Перевірити 2');
    await waitFor(() => expect(document.activeElement).toBe(section));
  });

  it('незавершену стартову перевірку дає продовжити', async () => {
    setNoRoadmap(false, { status: 'ACTIVE', checkedTopics: 1 });
    open('/goal');
    const link = (await current('Стартова перевірка')).getByRole('link');
    expect(link.getAttribute('href')).toBe('/goal/start-check');
  });

  it('коли всі теми вже оцінено, стартової перевірки не пропонує', async () => {
    setLevels({ css: 4, html: 5 });
    setNoRoadmap(true);
    replies[`POST ${ROADMAP}`] = roadmap({ status: 'COMPLETED', steps: [] });
    open('/goal');
    const panel = await current('Сформуйте дорожню карту');
    expect(panel.getByText(/стартова перевірка не потрібна/)).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Стартова перевірка' })).toBeNull();
    await userEvent.click(panel.getByRole('button', { name: 'Сформувати дорожню карту' }));
    expect(await current('Усі вимоги виконано')).toBeDefined();
  });

  it('після повернення до цілі нову перевірку не вимагає', async () => {
    setNoRoadmap(true, { status: 'COMPLETED', checkedTopics: 5 });
    open('/goal');
    const panel = await current('Сформуйте дорожню карту');
    expect(panel.getByRole('button', { name: 'Сформувати дорожню карту' })).toBeDefined();
  });
});

describe('дорожня карта', () => {
  it('зберігає порядок сервера, нумерує теми й починається з наступного кроку', async () => {
    open('/goal');
    expect(await rows()).toEqual([
      expect.stringMatching(
        /^1Наступний крокФорми.*Не оцінено\. Потрібен рівень 4 з 5\..*Перевірити знання Відкрити тему/,
      ),
      expect.stringMatching(
        /^2СтиліВаш рівень: 1 з 5\. Потрібен 4\.Бажано спершу: Форми\..*Вивчити тему/,
      ),
      expect.stringMatching(/^3Сітки.*Перевірити знання/),
      expect.stringMatching(/^4СкриптиВаш рівень: 0 з 5\. Потрібен 4\..*Вивчити тему/),
    ]);
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Форми');
    const panel = await current('Форми');
    expect(panel.getAllByRole('button')).toHaveLength(1);
  });

  it('на телефоні показує п’ять тем, решту — на вимогу', async () => {
    const keys = [1, 2, 3, 4, 5, 6, 7].map((n) => `t${n}`);
    replies[ROADMAP] = roadmap({
      steps: keys.map((key) => ({
        ...step('forms'),
        topic: { key, name: `Тема ${key}`, skill: 'HTML' },
      })),
    });
    open('/goal');
    const items = within((await map()).getAllByRole('list')[0]!).getAllByRole('listitem');
    const isHidden = () => items.map(({ className }) => className.includes('hidden sm:grid print:grid'));
    expect(isHidden()).toEqual([false, false, false, false, false, true, true, false]);
    const more = screen.getByRole('button', { name: 'Показати ще 2 теми' });
    await userEvent.click(more);
    expect(isHidden()).not.toContain(true);
    await userEvent.click(screen.getByRole('button', { name: 'Згорнути', expanded: true }));
    expect(isHidden()).toContain(true);
  });

  it('пояснює порядок пріоритетами всіх кроків, зокрема поточного', async () => {
    replies[ROADMAP] = roadmap({
      steps: [step('forms', { priority: 0.9 }), step('css', { priority: 0.4 })],
    });
    open('/goal');
    const details = (await screen.findByText('Чому такий порядок?')).closest('details')!;
    expect(details.open).toBe(false);
    expect([...details.querySelectorAll('dl > div')].map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^Форми0[.,]9/),
      expect.stringMatching(/^Стилі0[.,]4/),
    ]);
    // У друкованому звіті пояснення закрите, тож пріоритет стоїть біля кожної теми.
    const printed = screen.getAllByText(/^Пріоритет 0/);
    expect(printed).toHaveLength(2);
    expect(printed.every(({ className }) => className.includes('hidden'))).toBe(true);
  });

  it('кожна картка веде на сторінку теми, а кнопка починає перевірку', async () => {
    replies[`POST ${ATTEMPTS}`] = ok({ attempt: {} });
    open('/goal');
    for (const [name, key] of [['Форми', 'forms'], ['Стилі', 'css'], ['Сітки', 'grid'], ['Основи', 'html']]) {
      const link = await screen.findByRole('link', { name });
      expect(link.getAttribute('href')).toBe(`/goal/topics/${key}`);
    }
    // Навчання починається на сторінці теми, тож окремої кнопки в картці немає.
    expect(screen.queryByRole('button', { name: /: Стилі$/ })).toBeNull();

    // Без активної спроби екран перевірки повернув би назад.
    fetchMock.mockClear();
    setActive('grid');
    await userEvent.click(screen.getByRole('button', { name: 'Перевірити знання: Сітки' }));
    expect(started()).toEqual([JSON.stringify({ topic: 'grid' })]);
    expect(await screen.findByRole('heading', { name: 'Перевірка знань' })).toBeDefined();
  });

  it('крок навчання має одну головну дію', async () => {
    replies[ROADMAP] = roadmap({ steps: [step('css', { prerequisites: ['Форми'] })] });
    open('/goal');
    const panel = await current('Стилі');
    expect(panel.getByRole('link', { name: 'Вивчити тему' })).toBeDefined();
    expect(panel.getByRole('button', { name: 'Перевірити знання знову' })).toBeDefined();
    const reason = panel.getByText(/До потрібного рівня бракує 3 рівнів/).closest('details')!;
    expect(reason.open).toBe(false);
    expect(within(reason).getByText(/Відповідність зросте/).textContent).toMatch(
      /^Відповідність зросте з 41\s?% до 51\s?% після підтвердження рівня 4\. Бажано спершу: Форми\.$/,
    );
  });

  it('помилку запуску показує в картці натиснутої теми', async () => {
    replies[`POST ${ATTEMPTS}`] = errorReply(409, 'QUESTIONS_UNAVAILABLE', 'Бракує питань');
    open('/goal');
    await userEvent.click(await screen.findByRole('button', { name: 'Перевірити знання: Сітки' }));
    const alert = await screen.findByRole('alert');
    expect(alert.closest('li')!.textContent).toContain('Сітки');
    expect(document.activeElement?.contains(alert)).toBe(true);
  });

  it('якщо перевірку почали в іншій вкладці, дає обрати', async () => {
    replies[`POST ${ATTEMPTS}`] = errorReply(409, 'ACTIVE_ATTEMPT_EXISTS', 'Спершу завершіть');
    const router = open('/goal');
    const start = await screen.findByRole('button', { name: 'Перевірити знання: Сітки' });
    await userEvent.click(start);
    await userEvent.click(await screen.findByRole('button', { name: 'Залишитися тут' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.click(start);
    setActive('js');
    await userEvent.click(await screen.findByRole('button', { name: 'Продовжити перевірку' }));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
  });
});

describe('після стартової перевірки', () => {
  const COMPLETED = { status: 'COMPLETED', checkedTopics: 3 };
  const learning = { type: 'LEARNING', confirmedLevel: null };
  const signalled = [
    step('css', { ...learning, signal: 'WEAK' }),
    step('js', { ...learning, signal: 'NOT_STUDIED' }),
    step('grid', { signal: 'WAITING', prerequisites: ['Стилі'] }),
    step('forms', { signal: 'GOOD' }),
    step('html', {
      signal: 'DEFERRED',
      type: 'DIAGNOSTIC',
      confirmedLevel: null,
      deferredBy: 'Форми',
    }),
  ];
  beforeEach(() => {
    setLevels({ forms: null, css: null, js: null, grid: null, html: null });
    replies[ROADMAP] = roadmap({ startCheck: COMPLETED, steps: signalled });
  });

  it('показує, що вже відомо, і перший крок', async () => {
    open('/goal');
    const panel = await current('Стилі');
    expect(await knowledge()).toBe('Підтверджено 0Вивчити 2Перевірити 3');
    expect(panel.getByText(/викликала труднощі/)).toBeDefined();
    expect(panel.getByRole('link', { name: 'Почати з матеріалу' })).toBeDefined();
    expect(panel.getByRole('button', { name: 'Перевірити знання' })).toBeDefined();
    expect(panel.getByText(/жодна тема, яку варто вчити чи перевірити зараз/)).toBeDefined();
  });

  it('відомі теми відділяє від тих, які варто вчити чи перевірити', async () => {
    open('/goal');
    const region = await map();
    expect(within(region.getAllByRole('list')[0]!).getAllByRole('listitem')).toHaveLength(3);
    const text = (await rows()).join('\n');
    expect(text).toMatch(/^1Наступний крокСтиліНа старті: 0 правильних відповідей із 2.*Почати з матеріалу/);
    expect(text).toMatch(/2Скрипти.*Ще не вивчали.*Почати з матеріалу/);
    expect(text).toMatch(/3Сітки.*Не оцінено.*Бажано спершу: Стилі.*Перевірити знання/);
    const group = region.getByRole('region', { name: 'Схоже, знаю' });
    expect(group.className).toContain('hidden print:block');
    await userEvent.click(region.getByRole('tab', { name: 'Схоже, знаю 2' }));
    expect(group.className).not.toContain('hidden');
    expect(
      within(group)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      expect.stringMatching(/^Форми.*На старті: 2 правильні відповіді із 2.*Підтвердити рівень/),
      expect.stringMatching(/^Основи.*Ви впоралися з темою «Форми».*Перевірити знання/),
    ]);
    // Попередній висновок не видаємо за підтверджений рівень.
    expect(screen.queryByText(/Ваш рівень:/)).toBeNull();
    expect(screen.queryByText(/^Відповідність цілі/)).toBeNull();
  });

  it('непевні знання пропонує уточнити повною перевіркою', async () => {
    replies[ROADMAP] = roadmap({
      startCheck: COMPLETED,
      steps: [step('grid', { signal: 'MIXED' })],
    });
    replies[`POST ${ATTEMPTS}`] = ok({ attempt: {} });
    open('/goal');
    const button = (await current('Сітки')).getByRole('button', { name: 'Уточнити рівень' });
    setActive('grid');
    await userEvent.click(button);
    expect(started()).toEqual([JSON.stringify({ topic: 'grid' })]);
  });

  it('коли лишилося тільки підтвердити, показує ці теми одразу', async () => {
    replies[ROADMAP] = roadmap({
      startCheck: COMPLETED,
      steps: [step('forms', { signal: 'GOOD' })],
    });
    open('/goal');
    const panel = await current('Форми');
    expect(panel.getByRole('button', { name: 'Підтвердити рівень' })).toBeDefined();
    expect(panel.queryByText('Чому ця тема?')).toBeNull();
    // Окремої теми для опрацювання немає, тож ця вкладка перша.
    expect(screen.queryByRole('tab', { name: /Опрацювати/ })).toBeNull();
    expect((await rows())[0]).toMatch(/^Наступний крокФорми/);
  });

  it('тим, хто має карту без стартової перевірки, пропонує її пройти', async () => {
    replies[ROADMAP] = roadmap({ steps: [step('forms'), step('grid'), step('css', learning)] });
    open('/goal');
    const link = (await map()).getByRole('link', { name: 'Стартова перевірка' });
    expect(link.getAttribute('href')).toBe('/goal/start-check');
  });
});

describe('незавершена перевірка', () => {
  it('має пріоритет, а рекомендований крок лишається в карті', async () => {
    setActive('grid');
    const router = open('/goal');
    const panel = await current('Сітки');
    expect(panel.getAllByText('Продовжити перевірку')).toHaveLength(2);
    // Тему обрав користувач, а не алгоритм.
    expect(panel.queryByText('Чому ця тема?')).toBeNull();
    expect(panel.getByText(/Потрібен рівень 4 з 5/)).toBeDefined();
    expect((await rows()).map((row) => row!.slice(0, 5))).toEqual([
      '3Прод',
      '1Форм',
      '2Стил',
      '4Скри',
    ]);
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Сітки');
    // Іншу перевірку сервер не почне, а теми відкриті.
    expect(screen.getAllByText('Спершу завершіть розпочату перевірку')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Перевірити знання/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Стилі' })).toBeDefined();

    await userEvent.click(panel.getByRole('link', { name: /Продовжити перевірку/ }));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    expect(router.state.location.state).toEqual({ from: '/goal' });
  });

  it('повторна перевірка завершеної теми не ховає жодного кроку', async () => {
    setActive('html');
    open('/goal');
    await current('Основи');
    // Рядок перевірки й усі чотири незавершені теми.
    expect(await rows()).toHaveLength(5);
  });
});

describe('завершені теми', () => {
  it('у вкладці карти, з рівнем і посиланням на тему', async () => {
    open('/goal');
    const list = await screen.findByRole('region', { name: 'Підтверджено' });
    // У друкованому звіті вони є завжди.
    expect(list.className).toContain('hidden print:block');
    await userEvent.click(screen.getByRole('tab', { name: 'Підтверджено 1' }));
    expect(list.className).not.toContain('hidden');
    expect(list.textContent).toMatch(/завершено 20/);
    expect(list.textContent).toMatch(/Основи.*Ваш рівень: 5 з 5\. Потрібен 4/);
    expect(
      within(list).getByRole('link', { name: 'Основи' }).getAttribute('href'),
    ).toBe('/goal/topics/html');
    // Повторна перевірка — на сторінці теми.
    expect(within(list).queryByRole('button')).toBeNull();
  });

  it('тема, виконана ще до карти, не має посилання на закриті матеріали', async () => {
    replies[ROADMAP] = roadmap({ steps: [step('forms')] });
    open('/goal');
    await screen.findByRole('tab', { name: 'Підтверджено 1' });
    expect(screen.queryByRole('link', { name: 'Основи' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Перевірити знання знову: Основи' })).toBeDefined();
  });

  it('коли все виконано, показує їх одразу й пропонує нову ціль', async () => {
    setLevels({ html: 5 });
    replies[ROADMAP] = roadmap({ status: 'COMPLETED', steps: [] });
    replies['/api/career/profiles'] = ok({
      profiles: [{ ...TARGET, skills: ['HTML'], topicCount: 5 }],
    });
    open('/goal');
    const panel = await current('Усі вимоги виконано');
    const toggle = screen.getByRole('button', { name: 'Завершені теми (1)' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByRole('region', { name: 'Персональна дорожня карта' })).toBeNull();
    await userEvent.click(panel.getByRole('button', { name: 'Обрати нову ціль' }));
    expect(await screen.findByRole('heading', { name: 'Змінити ціль' })).toBeDefined();
  });
});

describe('навігація', () => {
  it('гостя переводить на вхід', async () => {
    replies['/api/auth/me'] = errorReply(401, 'UNAUTHENTICATED', 'Потрібно увійти');
    const router = open('/goal');
    await screen.findByRole('heading', { name: 'Вхід' });
    expect(router.state.location.pathname).toBe('/login');
  });
});

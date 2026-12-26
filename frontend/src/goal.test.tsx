import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();

const GOAL = '/api/career/goal';
const PROFILES = '/api/career/profiles';
const PREVIOUS = '/api/career/goals/previous';
const frontend = { key: 'frontend', name: 'Frontend' };
const backend = { key: 'backend', name: 'Backend' };

const goal = (level: string) => ({
  status: 200,
  body: {
    goal: {
      profession: frontend,
      level,
      selectedAt: '2026-12-20T10:00:00.000Z',
      topicCount: 10,
      initialTopics: [],
    },
  },
});
const profile = (profession: object, level: string, topicCount: number) => ({
  profession,
  level,
  skills: ['HTML', 'CSS'],
  topicCount,
});
const value = (label: string) => screen.getByLabelText<HTMLSelectElement>(label).value;
const saved = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT');

beforeEach(() => {
  replies['/api/auth/me'] = {
    status: 200,
    body: { user: { id: 1, email: 'user@example.com', role: 'USER' } },
  };
  replies[GOAL] = { status: 200, body: { goal: null } };
  replies[PREVIOUS] = { status: 200, body: { goals: [] } };
  replies[PROFILES] = {
    status: 200,
    body: {
      profiles: [
        profile(frontend, 'TRAINEE', 2),
        profile(frontend, 'JUNIOR', 10),
        profile(backend, 'TRAINEE', 5),
      ],
    },
  };
});

describe('сторінка цілі', () => {
  it('гостя переводить на вхід', async () => {
    replies['/api/auth/me'] = errorReply(401, 'UNAUTHENTICATED', 'Потрібно увійти');
    const router = open('/goal');
    await screen.findByRole('heading', { name: 'Вхід' });
    expect(router.state.location.pathname).toBe('/login');
  });

  it('зберігає вибрану ціль і переводить на неї фокус', async () => {
    replies[`PUT ${GOAL}`] = goal('JUNIOR');
    open('/goal');
    await userEvent.selectOptions(await screen.findByLabelText('Професійний рівень'), 'JUNIOR');
    expect(screen.getByText('10 навчальних тем')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Скасувати' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Обрати ціль' }));

    const heading = await screen.findByRole('heading', { name: 'Frontend · Junior' });
    expect(document.activeElement).toBe(heading);
    expect(saved()[0]![1]!.body).toBe(
      JSON.stringify({ profession: 'frontend', level: 'JUNIOR' }),
    );
  });

  it('за замовчуванням пропонує перший профіль, пояснює рівень і веде до його вимог', async () => {
    open('/goal');
    const level = await screen.findByLabelText('Професійний рівень');
    expect([value('Професія'), value('Професійний рівень')]).toEqual(['frontend', 'TRAINEE']);
    const hint = () => document.getElementById(level.getAttribute('aria-describedby')!)!.textContent;
    const link = () => screen.getByRole('link', { name: 'Переглянути вимоги вакансій' });
    expect(hint()).toMatch(/^Основи/);
    expect(link().getAttribute('href')).toBe('/analytics?profession=frontend&level=TRAINEE');

    await userEvent.selectOptions(level, 'JUNIOR');
    expect(hint()).toMatch(/^Глибші знання/);
    expect(link().getAttribute('href')).toBe('/analytics?profession=frontend&level=JUNIOR');
  });

  it('після зміни професії лишає доступний для неї рівень', async () => {
    open('/goal');
    await userEvent.selectOptions(await screen.findByLabelText('Професійний рівень'), 'JUNIOR');
    await userEvent.selectOptions(screen.getByLabelText('Професія'), 'backend');
    expect(value('Професійний рівень')).toBe('TRAINEE');
  });

  it('попереджає про наслідки лише за зміни цілі та дозволяє скасувати', async () => {
    replies[GOAL] = goal('TRAINEE');
    open('/goal');
    await userEvent.click(await screen.findByRole('button', { name: 'Змінити ціль' }));
    const save = await screen.findByRole<HTMLButtonElement>('button', { name: 'Зберегти ціль' });
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Змінити ціль' }));
    expect(value('Професійний рівень')).toBe('TRAINEE');
    expect(save.disabled).toBe(true);
    expect(screen.queryByText(/перейде до попередніх/)).toBeNull();

    await userEvent.selectOptions(screen.getByLabelText('Професійний рівень'), 'JUNIOR');
    expect(screen.getByText(/перейде до попередніх.*Підтверджені рівні збережуться/)).toBeDefined();

    await userEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    expect(screen.getByRole('heading', { name: 'Frontend · Trainee' })).toBeDefined();
    expect(saved()).toHaveLength(0);
  });

  it('після зміни цілі перечитує прогрес і план', async () => {
    replies[GOAL] = goal('TRAINEE');
    replies[`PUT ${GOAL}`] = goal('JUNIOR');
    open('/goal');
    await userEvent.click(await screen.findByRole('button', { name: 'Змінити ціль' }));
    await userEvent.selectOptions(await screen.findByLabelText('Професійний рівень'), 'JUNIOR');
    const reads = () =>
      fetchMock.mock.calls.filter(([path]) => String(path) === '/api/career/skill-gap').length;
    const before = reads();
    await userEvent.click(screen.getByRole('button', { name: 'Зберегти ціль' }));
    await screen.findByRole('heading', { name: 'Frontend · Junior' });
    expect(reads()).toBe(before + 1);
  });

  describe('попередні цілі', () => {
    const previous = (profession: object, level: string, extra = {}) => ({
      profession,
      level,
      selectedAt: '2026-12-01T10:00:00.000Z',
      archivedAt: '2026-12-20T10:00:00.000Z',
      completedAt: null,
      topicCount: 10,
      knownTopicCount: 3,
      ...extra,
    });
    const openArchive = async () => {
      open('/goal');
      await userEvent.click(await screen.findByRole('button', { name: 'Змінити ціль' }));
      const section = await screen.findByRole('region', { name: 'Попередні цілі' });
      return within(section).getAllByRole('listitem').map((item) => within(item));
    };

    beforeEach(() => {
      replies[GOAL] = goal('TRAINEE');
      replies[PREVIOUS] = {
        status: 200,
        body: {
          goals: [
            previous(frontend, 'JUNIOR'),
            previous({ key: 'qa', name: 'QA' }, 'TRAINEE', {
              archivedAt: '2026-12-01T12:00:00.000Z',
              completedAt: '2026-12-01T11:00:00.000Z',
              knownTopicCount: 10,
            }),
          ],
        },
      };
    });

    it('показує період, результат і чи можна повернутися', async () => {
      const [first, second] = await openArchive();
      expect(first!.getByText('Frontend · Junior')).toBeDefined();
      expect(first!.getByText('1 грудня 2026 р. – 20 грудня 2026 р.')).toBeDefined();
      expect(first!.getByText('Зараз підтверджено 3 з 10 тем')).toBeDefined();
      expect(first!.queryByText(/Ціль досягнуто/)).toBeNull();

      expect(second!.getByText('1 грудня 2026 р.')).toBeDefined();
      expect(second!.getByText(/Ціль досягнуто/)).toBeDefined();
      // Профіль зняли з публікації.
      expect(second!.getByText('Більше недоступна')).toBeDefined();
      expect(second!.queryByRole('button')).toBeNull();
    });

    it('повертає до цілі, а помилку показує біля неї', async () => {
      replies[`PUT ${GOAL}`] = errorReply(404, 'PROFILE_NOT_FOUND', 'Профіль недоступний');
      const [first] = await openArchive();
      const button = first!.getByRole('button', { name: 'Повернутися до цілі Frontend · Junior' });
      await userEvent.click(button);
      expect((await first!.findByRole('alert')).textContent).toContain('Профіль недоступний');

      replies[`PUT ${GOAL}`] = goal('JUNIOR');
      await userEvent.click(button);
      const heading = await screen.findByRole('heading', { name: 'Frontend · Junior' });
      expect(document.activeElement).toBe(heading);
      expect(saved().at(-1)![1]!.body).toBe(
        JSON.stringify({ profession: 'frontend', level: 'JUNIOR' }),
      );
    });

    it('без попередніх цілей розділу немає', async () => {
      replies[PREVIOUS] = { status: 200, body: { goals: [] } };
      open('/goal');
      await userEvent.click(await screen.findByRole('button', { name: 'Змінити ціль' }));
      await screen.findByRole('button', { name: 'Зберегти ціль' });
      expect(screen.queryByText('Попередні цілі')).toBeNull();
    });
  });

  it('після помилки збереження лишає вибір і показує причину', async () => {
    replies[`PUT ${GOAL}`] = errorReply(404, 'PROFILE_NOT_FOUND', 'Профіль недоступний');
    open('/goal');
    await userEvent.selectOptions(await screen.findByLabelText('Професійний рівень'), 'JUNIOR');
    await userEvent.click(screen.getByRole('button', { name: 'Обрати ціль' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Профіль недоступний');
    expect(value('Професійний рівень')).toBe('JUNIOR');
  });

  it('пояснює, що доступних професій немає', async () => {
    replies[PROFILES] = { status: 200, body: { profiles: [] } };
    open('/goal');
    expect(await screen.findByText('Доступних професій ще немає')).toBeDefined();
  });

  it('дає повторити завантаження цілі', async () => {
    replies[GOAL] = 'offline';
    open('/goal');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[GOAL] = goal('TRAINEE');
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Frontend · Trainee' })).toBeDefined();
  });
});

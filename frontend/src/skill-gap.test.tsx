import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { replies } = setupApi();
const PATH = '/api/career/skill-gap';

const topic = (
  name: string,
  confirmedLevel: number | null,
  gap: number | null,
  priority: number,
) => ({
  key: name,
  name,
  skill: 'HTML',
  requiredLevel: 4,
  confirmedLevel,
  gap,
  priority,
});
const setSkillGap = (changes: object) => {
  replies[PATH] = {
    status: 200,
    body: {
      skillGap: {
        profession: { key: 'frontend', name: 'Frontend' },
        level: 'JUNIOR',
        coverage: 0.8,
        confirmedMatch: 0.55,
        topics: [
          topic('Форми', null, null, 0.9),
          topic('Семантика', 0, 4, 0.8),
          topic('Таблиці', 2, 2, 0.333),
          topic('Основи', 5, 0, 0),
        ],
        ...changes,
      },
    },
  };
};
/** Елементи списку панелі із заголовком title. */
const group = (title: RegExp) => {
  const panel = screen.getByRole('heading', { name: title }).closest('section')!;
  return within(panel)
    .getAllByRole('listitem')
    .map((item) => item.textContent);
};

beforeEach(() => {
  replies['/api/auth/me'] = {
    status: 200,
    body: { user: { id: 1, email: 'user@example.com', role: 'USER' } },
  };
  setSkillGap({});
});

describe('сторінка Skill-Gap', () => {
  it('показує ціль, показники та розділяє прогалини, невідоме й виконане', async () => {
    open('/goal/skill-gap');
    await screen.findByRole('heading', { name: 'Frontend · Junior' });
    expect(screen.getByText(/^55\s?%$/)).toBeDefined();
    expect(screen.getByText(/^80\s?%$/)).toBeDefined();
    expect(screen.getByText(/не відсоток усіх ваших знань/)).toBeDefined();
    expect(screen.getByText(/Оцінено 3 з 4 тем/)).toBeDefined();

    expect(group(/^Прогалини/)).toEqual([
      expect.stringMatching(/Семантика.*Рівень 0 \/ потрібен 4.*Бракує 4 рівні.*Пріоритет 0,8/),
      expect.stringMatching(/Таблиці.*Рівень 2 \/ потрібен 4.*Бракує 2 рівні.*Пріоритет 0,33/),
    ]);
    const [unknown] = group(/^Ще не оцінені/);
    expect(unknown).toMatch(/Форми.*потрібен рівень 4.*Не оцінено/);
    expect(unknown).not.toContain('Бракує');
    expect(group(/^Вимогу виконано/)).toEqual([expect.stringContaining('Основи')]);
    expect(screen.getByRole('link', { name: 'Моя Roadmap' })).toBeDefined();
  });

  it('друкує звіт', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    open('/goal/skill-gap');
    await userEvent.click(await screen.findByRole('button', { name: 'Друк' }));
    expect(print).toHaveBeenCalledOnce();
  });

  it('без оцінок пропонує діагностику замість друку', async () => {
    setSkillGap({ coverage: 0, confirmedMatch: 0, topics: [topic('Форми', null, null, 0.9)] });
    open('/goal/skill-gap');
    expect(await screen.findByRole('heading', { name: 'Прогалини ще невідомі' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'До діагностики' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Моя Roadmap' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Друк' })).toBeNull();
  });

  it('без цілі пропонує її обрати', async () => {
    replies[PATH] = { status: 200, body: { skillGap: null } };
    open('/goal/skill-gap');
    expect(await screen.findByRole('link', { name: 'Обрати ціль' })).toBeDefined();
  });

  it('після помилки дає повторити', async () => {
    replies[PATH] = errorReply(500, 'INTERNAL_ERROR', 'Помилка');
    open('/goal/skill-gap');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    setSkillGap({});
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Frontend · Junior' })).toBeDefined();
  });

  it('гостя переводить на вхід', async () => {
    replies['/api/auth/me'] = errorReply(401, 'UNAUTHENTICATED', 'Потрібно увійти');
    const router = open('/goal/skill-gap');
    await screen.findByRole('heading', { name: 'Вхід' });
    expect(router.state.location.pathname).toBe('/login');
  });
});

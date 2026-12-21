import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorReply, open, setupApi } from './testing';

const { fetchMock, replies } = setupApi();
const PATH = '/api/career/roadmap';
const ok = (body: unknown) => ({ status: 200, body });

const step = (name: string, changes: object) => ({
  topic: { key: name, name, skill: 'HTML' },
  type: 'LEARNING',
  status: 'PENDING',
  targetLevel: 4,
  confirmedLevel: 1,
  prerequisites: [],
  priority: 0.5,
  position: 1,
  completedAt: null,
  ...changes,
});
const roadmap = (changes: object = {}) =>
  ok({
    roadmap: {
      profession: { key: 'frontend', name: 'Frontend' },
      level: 'JUNIOR',
      status: 'ACTIVE',
      canGenerate: true,
      steps: [
        step('Форми', { type: 'DIAGNOSTIC', confirmedLevel: null, priority: 0.9 }),
        step('Таблиці', { position: 2, prerequisites: ['Форми'], priority: 0.333 }),
        step('Основи', {
          status: 'COMPLETED',
          confirmedLevel: 5,
          position: null,
          completedAt: '2026-12-20T10:00:00.000Z',
        }),
      ],
      ...changes,
    },
  });
const notGenerated = (canGenerate: boolean) =>
  roadmap({ status: 'NOT_GENERATED', canGenerate, steps: [] });
/** Елементи списку панелі із заголовком title. */
const group = (title: RegExp) => {
  const panel = screen.getByRole('heading', { name: title }).closest('section')!;
  return within(panel)
    .getAllByRole('listitem')
    .map((item) => item.textContent);
};

beforeEach(() => {
  replies['/api/auth/me'] = ok({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
  replies[PATH] = roadmap();
});

describe('сторінка Roadmap', () => {
  it('показує кроки в порядку сервера, їхні типи, рівні, передумови та стан', async () => {
    open('/goal/roadmap');
    await screen.findByRole('heading', { name: 'Frontend · Junior' });
    const first = screen.getByRole('region', { name: 'Форми' });
    expect(first.textContent).toMatch(
      /^Наступний крокДіагностикаФорми.*потрібен рівень 4.*Не оцінено/,
    );
    expect(group(/^Наступні кроки \(1\)/)).toEqual([
      expect.stringMatching(/^2Таблиці.*Навчання.*Рівень 1 \/ потрібен 4.*Спершу: Форми/),
    ]);
    expect(group(/^Завершені/)).toEqual([
      expect.stringMatching(/^Основи.*Рівень 5 \/ потрібен 4.*Завершено.*20 грудня 2026/),
    ]);
  });

  it('числа пріоритету показує лише в деталях і друкованому звіті', async () => {
    open('/goal/roadmap');
    const details = (await screen.findByText('Чому такий порядок')).closest('details')!;
    expect(details.open).toBe(false);
    expect([...details.querySelectorAll('dl > div')].map((row) => row.textContent)).toEqual([
      'Форми0,9',
      'Таблиці0,33',
    ]);
    const printed = screen.getAllByText(/^Пріоритет \d/);
    expect(printed).toHaveLength(2);
    for (const note of printed) expect(note.className).toContain('hidden');
  });

  it('починає діагностику теми з плану', async () => {
    replies['POST /api/diagnostics/attempts'] = { status: 201, body: { attempt: {} } };
    const router = open('/goal/roadmap');
    await userEvent.click(await screen.findByRole('button', { name: 'Пройти діагностику: Форми' }));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!;
    expect(init!.body).toBe(JSON.stringify({ topic: 'Форми' }));
  });

  it.each(['Таблиці', 'Основи'])('дає перевірити знову тему «%s»', async (name) => {
    replies['POST /api/diagnostics/attempts'] = { status: 200, body: { attempt: {} } };
    const router = open('/goal/roadmap');
    await userEvent.click(await screen.findByRole('button', { name: `Повторити діагностику: ${name}` }));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
    const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!;
    expect(init!.body).toBe(JSON.stringify({ topic: name }));
  });

  it('навчальні й завершені кроки ведуть до матеріалів теми', async () => {
    open('/goal/roadmap');
    const link = await screen.findByRole('link', { name: 'Вивчати: Таблиці' });
    expect(link.getAttribute('href')).toBe('/goal/topics/Таблиці');
    expect(screen.getByRole('link', { name: 'Матеріали: Основи' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Вивчати: Форми' })).toBeNull();
  });

  it('попереджає про незавершену діагностику іншої теми й дає обрати', async () => {
    const message = 'Спершу завершіть або перервіть діагностику теми «Основи CSS»';
    replies['POST /api/diagnostics/attempts'] = errorReply(409, 'ACTIVE_ATTEMPT_EXISTS', message);
    const router = open('/goal/roadmap');
    const start = await screen.findByRole('button', { name: /Пройти діагностику/ });
    await userEvent.click(start);
    expect((await screen.findByRole('alert')).textContent).toContain('Основи CSS');
    expect(router.state.location.pathname).toBe('/goal/roadmap');

    await userEvent.click(screen.getByRole('button', { name: 'Залишитися тут' }));
    expect(screen.queryByRole('alert')).toBeNull();

    await userEvent.click(start);
    await userEvent.click(await screen.findByRole('button', { name: 'Відкрити незавершену' }));
    expect(router.state.location.pathname).toBe('/goal/diagnostics');
  });

  it('друкує план', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    open('/goal/roadmap');
    await userEvent.click(await screen.findByRole('button', { name: 'Друк' }));
    expect(print).toHaveBeenCalledOnce();
  });

  it('формує план після діагностики', async () => {
    replies[PATH] = notGenerated(true);
    replies[`POST ${PATH}`] = roadmap();
    open('/goal/roadmap');
    const generate = await screen.findByRole('button', { name: 'Сформувати Roadmap' });
    expect(screen.queryByRole('button', { name: 'Друк' })).toBeNull();
    await userEvent.click(generate);
    expect(await screen.findByRole('heading', { name: 'Форми' })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Кроки Roadmap' }));
  });

  it('показує помилку формування і дає повторити', async () => {
    replies[PATH] = notGenerated(true);
    replies[`POST ${PATH}`] = 'offline';
    open('/goal/roadmap');
    await userEvent.click(await screen.findByRole('button', { name: 'Сформувати Roadmap' }));
    expect(await screen.findByRole('alert')).toBeDefined();
    const retry = screen.getByRole<HTMLButtonElement>('button', { name: 'Сформувати Roadmap' });
    expect(retry.disabled).toBe(false);
  });

  it('без оцінених тем веде до діагностики', async () => {
    replies[PATH] = notGenerated(false);
    open('/goal/roadmap');
    expect(await screen.findByRole('link', { name: 'До діагностики' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Сформувати Roadmap' })).toBeNull();
  });

  it('показує завершений план, навіть якщо кроків не було', async () => {
    replies[PATH] = roadmap({ status: 'COMPLETED', steps: [] });
    open('/goal/roadmap');
    expect(await screen.findByRole('heading', { name: 'Усі вимоги виконано' })).toBeDefined();
  });

  it('без цілі пропонує її обрати', async () => {
    replies[PATH] = ok({ roadmap: null });
    open('/goal/roadmap');
    expect(await screen.findByRole('link', { name: 'Обрати ціль' })).toBeDefined();
  });

  it('після помилки завантаження дає повторити', async () => {
    replies[PATH] = errorReply(500, 'INTERNAL_ERROR', 'Помилка');
    open('/goal/roadmap');
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    replies[PATH] = roadmap();
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Форми' })).toBeDefined();
  });
});

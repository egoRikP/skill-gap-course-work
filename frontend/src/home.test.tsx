import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { open, setupApi } from './testing';

const { replies } = setupApi();

const PROFESSIONS = '/api/market/professions';
const FRONTEND = '/api/market/analytics?profession=frontend&level=JUNIOR';
const BACKEND = '/api/market/analytics?profession=backend-nodejs&level=JUNIOR';
const professions = (...keys: string[]) => ({
  status: 200,
  body: {
    professions: keys.map((key) => ({ key, name: key, levels: ['JUNIOR'], years: [], skills: [] })),
  },
});

beforeEach(() => {
  replies[PROFESSIONS] = professions('frontend', 'backend-nodejs');
});

const skill = (name: string, vacancyCount: number) => ({
  key: name.toLowerCase(),
  name,
  vacancyCount,
  share: vacancyCount / 100,
});
const pair = (names: string[], vacancyCount: number) => ({
  skills: names.map((name) => ({ key: name.toLowerCase(), name })),
  vacancyCount,
  share: vacancyCount / 100,
});

function reply(pairs: ReturnType<typeof pair>[], reactCount = 50) {
  replies[FRONTEND] = {
    status: 200,
    body: {
      sampleSize: 100,
      minSampleSize: 30,
      sources: ['djinni-recruitment-english'],
      period: { from: '2020-01', to: '2023-09' },
      skills: [skill('JavaScript', 80), skill('CSS', 60), skill('React', reactCount)],
      pairs,
      triples: [],
    },
  };
}

const PAIRS = [
  pair(['JavaScript', 'CSS'], 45),
  pair(['JavaScript', 'React'], 40),
  pair(['CSS', 'React'], 35),
  pair(['React', 'Git'], 20),
  pair(['React', 'Jest'], 10),
];

describe('головна сторінка', () => {
  it('показує три найчастіші супутники React і веде до аналізу комбінацій', async () => {
    reply(PAIRS);
    open('/');
    const block = within(await screen.findByRole('region', { name: /У вакансіях із React/ }));
    expect(block.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      '80%JavaScript',
      '70%CSS',
      '40%Git',
    ]);
    expect(block.getByRole('link').getAttribute('href')).toBe(
      '/analytics?profession=frontend&level=JUNIOR&view=combinations&skills=react',
    );
    expect(screen.queryByText(/без реєстрації/)).toBeNull();
  });

  it.each([
    ['немає комбінацій', [], 50],
    ['вакансій із React замало', PAIRS, 29],
  ])('ховає комбінації, якщо %s', async (_case, pairs, reactCount) => {
    reply(pairs, reactCount);
    open('/');
    expect(await screen.findByText('JavaScript')).toBeDefined();
    expect(screen.queryByText(/також згадують/)).toBeNull();
  });

  it('перемикає напрям і не показує навичку, яка є в усіх вакансіях', async () => {
    reply(PAIRS);
    replies[BACKEND] = {
      status: 200,
      body: {
        ...(replies[FRONTEND] as { body: object }).body,
        skills: [skill('NodeJS', 100), skill('SQL', 60)],
        pairs: [pair(['NodeJS', 'SQL'], 60), pair(['SQL', 'TypeScript'], 30)],
      },
    };
    open('/');
    await screen.findByRole('region', { name: /У вакансіях із React/ });
    await userEvent.click(await screen.findByRole('tab', { name: 'Backend' }));
    const block = within(await screen.findByRole('region', { name: /У вакансіях із SQL/ }));
    expect(block.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      '50%TypeScript',
    ]);
    expect(block.getByRole('link').getAttribute('href')).toContain('profession=backend-nodejs');
  });

  it('після збою одного напряму лишає перемикач і дає повторити', async () => {
    reply(PAIRS);
    replies[BACKEND] = 'offline';
    open('/');
    await userEvent.click(await screen.findByRole('tab', { name: 'Backend' }));
    expect(await screen.findByRole('button', { name: 'Спробувати ще раз' })).toBeDefined();
    await userEvent.click(screen.getByRole('tab', { name: 'Frontend' }));
    expect(await screen.findByRole('region', { name: /У вакансіях із React/ })).toBeDefined();
  });

  it('без вакансій Backend перемикача немає', async () => {
    reply(PAIRS);
    replies[PROFESSIONS] = professions('frontend');
    open('/');
    expect(await screen.findByText('Frontend · Junior')).toBeDefined();
    expect(screen.queryByRole('tab')).toBeNull();
  });
});

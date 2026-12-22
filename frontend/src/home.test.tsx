import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { open, setupApi } from './testing';

const { replies } = setupApi();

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
  replies['/api/market/analytics?profession=frontend&level=JUNIOR'] = {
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
});

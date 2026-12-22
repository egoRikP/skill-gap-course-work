import { describe, expect, it } from 'vitest';
import { calculateYearTrends, type DatedVacancy } from './skill-trends.js';

const date = (value: string) => new Date(`${value}T00:00:00Z`);
const vacancy = (publishedAt: string | null, ...skills: string[]): DatedVacancy => ({
  publishedAt: publishedAt === null ? null : date(publishedAt),
  skills,
  skillsProcessed: true,
});
const months = (year: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => new Date(Date.UTC(year, from - 1 + i, 1)));

describe('calculateYearTrends', () => {
  it('рахує частоту окремо для кожного року з межами включно', () => {
    const trends = calculateYearTrends(
      [
        vacancy('2020-01-01', 'react', 'react'),
        vacancy('2020-12-31'),
        vacancy('2021-01-01', 'react', 'css'),
        { ...vacancy('2021-02-01', 'css'), skillsProcessed: false },
        vacancy(null, 'react'),
      ],
      [...months(2020, 1, 12), ...months(2021, 1, 12)],
      ['react', 'css'],
    );
    expect(trends).toMatchObject([
      {
        year: 2020,
        sampleSize: 2,
        isPartial: false,
        skills: [
          { skill: 'react', vacancyCount: 1, share: 0.5 },
          { skill: 'css', vacancyCount: 0, share: 0 },
        ],
      },
      { year: 2021, sampleSize: 1, skills: [{ share: 1 }, { share: 1 }] },
    ]);
  });

  it('рік без вакансій має невідому частоту, а рік без згадок — нульову', () => {
    const trends = calculateYearTrends(
      [vacancy('2020-05-01', 'css'), vacancy('2022-05-01', 'react')],
      [...months(2020, 1, 12), ...months(2022, 1, 12)],
      ['react'],
    );
    expect(trends.map(({ year, sampleSize, skills }) => [year, sampleSize, skills[0]!.share])).toEqual([
      [2020, 1, 0],
      [2021, 0, null],
      [2022, 1, 1],
    ]);
    expect(trends[1]).toMatchObject({ coveredMonths: [], isPartial: false });
  });

  it('позначає неповний рік будь-де в періоді, а не лише скраю', () => {
    const trends = calculateYearTrends(
      [],
      [...months(2020, 1, 12), ...months(2021, 1, 9), ...months(2022, 3, 12), ...months(2023, 1, 12)],
      [],
    );
    expect(trends.map(({ isPartial }) => isPartial)).toEqual([false, true, true, false]);
    expect(trends[1]!.coveredMonths).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('рідкісні вакансії рівня не роблять рік неповним', () => {
    const [trend] = calculateYearTrends([vacancy('2020-03-01')], months(2020, 1, 12), []);
    expect(trend).toMatchObject({ sampleSize: 1, isPartial: false });
  });

  it('без дат повертає порожній перелік', () => {
    expect(calculateYearTrends([vacancy(null, 'react')], [], ['react'])).toEqual([]);
  });
});

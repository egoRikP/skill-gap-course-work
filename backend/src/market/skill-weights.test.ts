import { describe, expect, it } from 'vitest';
import {
  calculateSkillWeights,
  countSkillFrequencies,
  type SampleVacancy,
} from './skill-weights.js';

/** total вакансій, у перших withSkill з яких є навичка js. */
const sample = (total: number, withSkill: number): SampleVacancy[] =>
  Array.from({ length: total }, (_, i) => ({
    skills: i < withSkill ? ['js'] : [],
    skillsProcessed: true,
  }));

const weightOf = (vacancies: SampleVacancy[], expertWeight: number) =>
  calculateSkillWeights(countSkillFrequencies(vacancies), [{ skill: 'js', expertWeight }])[0]!;

describe('countSkillFrequencies', () => {
  it('рахує навичку один раз на вакансію', () => {
    const { sampleSize, vacancyCounts } = countSkillFrequencies([
      { skills: ['js', 'js', 'css'], skillsProcessed: true },
      { skills: ['js'], skillsProcessed: true },
    ]);
    expect(sampleSize).toBe(2);
    expect(Object.fromEntries(vacancyCounts)).toEqual({ js: 2, css: 1 });
  });

  it('включає до N вакансії без навичок, але не пошкоджені', () => {
    const { sampleSize, vacancyCounts } = countSkillFrequencies([
      { skills: [], skillsProcessed: true },
      { skills: ['js'], skillsProcessed: true },
      { skills: ['js'], skillsProcessed: false },
    ]);
    expect(sampleSize).toBe(2);
    expect(vacancyCounts.get('js')).toBe(1);
  });
});

describe('calculateSkillWeights', () => {
  it('відповідає ручному прикладу: N=100, n=70, E=0,9 → D=0,7, W=0,8', () => {
    const result = weightOf(sample(100, 70), 0.9);
    expect(result.vacancyCount).toBe(70);
    expect(result.marketShare).toBeCloseTo(0.7, 10);
    expect(result.weight).toBeCloseTo(0.8, 10);
  });

  it('до порогу N=30 використовує лише експертну вагу, але показує частоту', () => {
    expect(weightOf(sample(29, 29), 0.5)).toMatchObject({ marketShare: 1, weight: 0.5 });
    expect(weightOf(sample(30, 30), 0.5)).toMatchObject({ marketShare: 1, weight: 0.75 });
  });

  it('для порожньої вибірки не ділить на нуль: частота невідома, W=E', () => {
    expect(weightOf([], 0.9)).toEqual({
      skill: 'js',
      vacancyCount: 0,
      marketShare: null,
      expertWeight: 0.9,
      weight: 0.9,
    });
  });

  it('навичка, якої немає у вакансіях, має D=0 і додатну вагу', () => {
    expect(weightOf(sample(40, 0), 0.6)).toMatchObject({ marketShare: 0, weight: 0.3 });
  });

  it('повертає ваги лише для навичок профілю', () => {
    const frequencies = countSkillFrequencies([{ skills: ['js', 'php'], skillsProcessed: true }]);
    const weights = calculateSkillWeights(frequencies, [
      { skill: 'css', expertWeight: 1 },
      { skill: 'js', expertWeight: 1 },
    ]);
    expect(weights.map((w) => w.skill)).toEqual(['css', 'js']);
  });
});

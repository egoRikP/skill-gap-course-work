import { describe, expect, it } from 'vitest';
import { describeSkillSet, rankCombinations } from './skill-combinations.js';
import type { SampleVacancy } from './skill-weights.js';

const sample = (...skillSets: string[][]): SampleVacancy[] =>
  skillSets.map((skills) => ({ skills, skillsProcessed: true }));
const UNPROCESSED: SampleVacancy = { skills: ['js', 'css'], skillsProcessed: false };

describe('rankCombinations', () => {
  it('рахує пари від усієї вибірки, зокрема вакансій без навичок', () => {
    const vacancies = [
      ...sample(['js', 'css'], ['css', 'js', 'js'], ['js', 'git'], ['git', 'js'], ['js'], []),
      UNPROCESSED,
    ];
    expect(rankCombinations(vacancies, 2, 10)).toEqual([
      { skills: ['js', 'css'], vacancyCount: 2, share: 2 / 6 },
      { skills: ['js', 'git'], vacancyCount: 2, share: 2 / 6 },
    ]);
  });

  it('рахує трійки, відкидає одиничні збіги й обмежує кількість', () => {
    const vacancies = sample(['a', 'b', 'c'], ['c', 'b', 'a'], ['a', 'b', 'd'], ['a', 'b']);
    expect(rankCombinations(vacancies, 3, 10)).toEqual([
      { skills: ['a', 'b', 'c'], vacancyCount: 2, share: 0.5 },
    ]);
    expect(rankCombinations(vacancies, 2, 1)).toEqual([
      { skills: ['a', 'b'], vacancyCount: 4, share: 1 },
    ]);
  });

  it('працює з довільним каталогом і не залежить від порядку вхідних даних', () => {
    const skills = Array.from({ length: 60 }, (_, i) => `skill-${i}`);
    const vacancies = sample(
      ...skills.flatMap((skill, i) => [
        [skill, skills[(i + 1) % 60]!],
        [skills[(i + 1) % 60]!, skill],
      ]),
    );
    const all = rankCombinations(vacancies, 2, 1000);
    expect(all).toHaveLength(60);
    expect(all.every(({ vacancyCount }) => vacancyCount === 2)).toBe(true);
    expect(rankCombinations([...vacancies].reverse(), 2, 1000)).toEqual(all);
  });

  it('для порожньої вибірки повертає порожній перелік', () => {
    expect(rankCombinations([], 2, 10)).toEqual([]);
    expect(rankCombinations(sample(['js'], []), 3, 10)).toEqual([]);
  });
});

describe('describeSkillSet', () => {
  it('розрізняє Support набору та Confidence супутніх навичок', () => {
    // Як у словнику: кожну згадку Sass зараховано і як CSS.
    const vacancies = sample(['css', 'sass'], ['css'], ['css'], ['js']);
    expect(describeSkillSet(vacancies, ['sass'])).toEqual({
      sampleSize: 4,
      vacancyCount: 1,
      share: 0.25,
      companions: [{ skill: 'css', vacancyCount: 1, confidence: 1, share: 0.75 }],
    });
    expect(describeSkillSet(vacancies, ['css', 'sass'])).toMatchObject({
      share: 0.25,
      companions: [],
    });
    expect(describeSkillSet(vacancies, ['css']).companions).toEqual([
      { skill: 'sass', vacancyCount: 1, confidence: 1 / 3, share: 0.25 },
    ]);
  });

  it('упорядковує супутні за спаданням Confidence, однакові — за ключем', () => {
    const vacancies = sample(['a', 'x', 'z', 'y'], ['a', 'z'], ['x']);
    expect(describeSkillSet(vacancies, ['a']).companions.map(({ skill }) => skill)).toEqual([
      'z',
      'x',
      'y',
    ]);
  });

  it('набір без збігів має нульову частку й не має Confidence', () => {
    expect(describeSkillSet(sample(['a'], ['b']), ['a', 'b'])).toEqual({
      sampleSize: 2,
      vacancyCount: 0,
      share: 0,
      companions: [],
    });
  });

  it('для порожньої вибірки частка невідома, а не нульова', () => {
    expect(describeSkillSet([UNPROCESSED], ['js'])).toEqual({
      sampleSize: 0,
      vacancyCount: 0,
      share: null,
      companions: [],
    });
  });
});

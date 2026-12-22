import { describe, expect, it } from 'vitest';
import { initialReason, stepReason } from './reason';
import type { Roadmap, RoadmapStep, SkillGap, SkillGapTopic } from './types';

const topic = (key: string, gap: number | null, priority: number): SkillGapTopic => ({
  key,
  name: `Тема ${key}`,
  skill: 'React',
  skillKey: 'react',
  requiredLevel: 3,
  confirmedLevel: gap === null ? null : 3 - gap,
  gap,
  priority,
});
const step = (key: string, priority: number, prerequisites: string[] = []): RoadmapStep => ({
  topic: { key, name: `Тема ${key}`, skill: 'React' },
  type: 'LEARNING',
  status: 'PENDING',
  targetLevel: 3,
  confirmedLevel: 1,
  prerequisites,
  priority,
  position: 1,
  completedAt: null,
});
const skillGap = (topics: SkillGapTopic[], size = 1086, marketShare: number | null = 0.547) =>
  ({
    sample: { size, minSize: 30, sources: [], period: null },
    skills: [{ key: 'react', name: 'React', marketShare }],
    topics,
  }) as unknown as SkillGap;
const explain = (steps: RoadmapStep[], gap: SkillGap) =>
  stepReason(steps[0]!, { steps } as Roadmap, gap).join(' ');

describe('stepReason', () => {
  it('неоцінену тему пояснює вагою, а не прогалиною', () => {
    const text = explain([step('a', 0.7)], skillGap([topic('a', null, 0.7)]));
    expect(text).toContain('Тему ще не оцінено');
    expect(text).toMatch(/React згадано у 54,7\s?% вакансій/);
    expect(text).toContain('порівну');
    expect(text).not.toContain('бракує');
  });

  it('прогалину пояснює її розміром і вагою', () => {
    const text = explain([step('a', 0.48)], skillGap([topic('a', 2, 0.48)]));
    expect(text).toContain('бракує 2 рівнів');
    expect(text).not.toContain('не оцінено');
  });

  it('успадкований пріоритет пояснює залежною темою, а не ринком', () => {
    const steps = [step('a', 0.6), step('b', 0.6, ['Тема a']), step('c', 0.3, ['Тема a'])];
    const text = explain(steps, skillGap([topic('a', 1, 0.2), topic('b', 2, 0.6)]));
    expect(text).toContain('спирається тема «Тема b»');
    expect(text).not.toContain('Тема c');
    expect(text).not.toContain('%');
  });

  it('похибка обчислень і нижчий пріоритет залежної теми не є причиною', () => {
    const steps = [step('a', 0.6 + 1e-12), step('b', 0.3, ['Тема a'])];
    expect(explain(steps, skillGap([topic('a', 2, 0.6)]))).not.toContain('спирається');
  });

  it.each([
    ['малу вибірку', 29, 0.5],
    ['невідому частоту', 0, null],
  ])('за %s не посилається на ринок', (_name, size, share) => {
    const text = explain([step('a', 0.7)], skillGap([topic('a', null, 0.7)], size, share));
    expect(text).toContain('лише експертна оцінка');
    expect(text).not.toContain('%');
  });

  it('30 вакансій уже достатньо', () => {
    const text = explain([step('a', 0.7)], skillGap([topic('a', null, 0.7)], 30));
    expect(text).toContain('%');
  });
});

it('початкову тему пояснює вагою навички', () => {
  const text = initialReason('a', skillGap([topic('a', null, 0.7)])).join(' ');
  expect(text).toContain('Це базова тема');
  expect(text).toContain('порівну');
});

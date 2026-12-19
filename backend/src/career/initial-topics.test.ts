import { describe, expect, it } from 'vitest';
import { selectInitialTopics } from './initial-topics.js';

const topic = (topicId: number, weight: number, isBase = true) => ({ topicId, weight, isBase });
const ids = (topics: { topicId: number }[]) => topics.map(({ topicId }) => topicId);

describe('selectInitialTopics', () => {
  it('впорядковує базові теми за вагою, а за рівності — за ID', () => {
    const topics = [topic(3, 0.7), topic(1, 0.5), topic(2, 0.7), topic(4, 0.9, false)];
    expect(ids(selectInitialTopics(topics, new Map()))).toEqual([2, 3, 1]);
  });

  it('бере не більше чотирьох тем', () => {
    const topics = [1, 2, 3, 4, 5].map((id) => topic(id, id / 10));
    expect(ids(selectInitialTopics(topics, new Map()))).toEqual([5, 4, 3, 2]);
  });

  it('позначає оцінені теми, не замінює їх і відрізняє 0 від невідомого рівня', () => {
    const topics = [topic(1, 0.9), topic(2, 0.8), topic(3, 0.7), topic(4, 0.6), topic(5, 0.5)];
    const levels = new Map([
      [1, 0],
      [2, 4],
      [5, 3],
    ]);
    expect(
      selectInitialTopics(topics, levels).map((t) => [t.topicId, t.confirmedLevel]),
    ).toEqual([
      [1, 0],
      [2, 4],
      [3, null],
      [4, null],
    ]);
  });
});

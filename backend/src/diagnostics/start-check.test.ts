import { describe, expect, it } from 'vitest';
import {
  evaluateStartCheck,
  findNotStudied,
  MAX_START_QUESTIONS,
  maxStartQuestions,
  nextStartTopic,
  type StartEvidence,
  type StartTopic,
} from './start-check.js';

const topic = (topicId: number, prerequisiteIds: number[] = [], changes = {}): StartTopic => ({
  topicId,
  skillWeight: 0.5,
  requiredLevel: 3,
  confirmedLevel: null,
  prerequisiteIds,
  ...changes,
});
/** Ланцюг 1 → 2 → 3 та окрема тема 4. */
const CHAIN = [topic(1), topic(2, [1]), topic(3, [2]), topic(4)];

const evidence = (scores: Record<number, number>, notStudied: number[] = []): StartEvidence => ({
  answers: Object.entries(scores).flatMap(([id, correct]) =>
    [0, 1].map((index) => ({ topicId: Number(id), isCorrect: index < correct })),
  ),
  notStudied: new Set(notStudied),
});
const signals = (topics: StartTopic[], given: StartEvidence) =>
  Object.fromEntries(
    [...evaluateStartCheck(topics, given)].map(([id, { signal }]) => [id, signal]),
  );
const all = (topics: StartTopic[]) => new Set(topics.map(({ topicId }) => topicId));

describe('попередні висновки', () => {
  it.each([
    [0, 'WEAK'],
    [1, 'MIXED'],
    [2, 'GOOD'],
  ])('%i правильних із двох — %s', (correct, signal) => {
    expect(signals([topic(1)], evidence({ 1: correct }))).toEqual({ 1: signal });
  });

  it('однієї відповіді замало', () => {
    const given = { answers: [{ topicId: 1, isCorrect: true }], notStudied: new Set<number>() };
    expect(signals([topic(1)], given)).toEqual({ 1: null });
  });

  it('відомі теми відкладають перевірку всіх передумов, але не залежних тем', () => {
    const result = evaluateStartCheck(CHAIN, evidence({ 2: 2 }));
    expect(result.get(1)).toEqual({ signal: 'DEFERRED', deferredBy: 2 });
    expect(result.get(3)).toEqual({ signal: null, deferredBy: null });
  });

  it.each([
    ['помилки', evidence({ 1: 0 })],
    ['непевні відповіді', evidence({ 1: 1 })],
    ['«Не вивчав»', evidence({}, [1])],
  ])('%s: залежні теми чекають, але прогалинами не стають', (_name, given) => {
    expect(signals(CHAIN, given)).toMatchObject({ 2: 'WAITING', 3: 'WAITING', 4: null });
  });

  it('власні відповіді важливіші за висновок із графа', () => {
    expect(signals(CHAIN, evidence({ 1: 0, 3: 2 }))).toMatchObject({
      1: 'WEAK',
      2: 'DEFERRED',
      3: 'GOOD',
    });
  });

  it('повна перевірка спростовує висновок і все, що на нього спиралося', () => {
    const refuted = CHAIN.map((item) =>
      item.topicId === 3 ? { ...item, confirmedLevel: 1 } : item,
    );
    expect(signals(refuted, evidence({ 3: 2, 4: 2 }))).toEqual({
      1: null,
      2: null,
      3: null,
      4: 'GOOD',
    });
  });

  it('підтверджена повною перевіркою тема теж відкладає передумови', () => {
    const confirmed = CHAIN.map((item) =>
      item.topicId === 3 ? { ...item, confirmedLevel: 3 } : item,
    );
    expect(signals(confirmed, evidence({}))).toMatchObject({ 1: 'DEFERRED', 2: 'DEFERRED' });
  });
});

describe('позначки «вже вивчав»', () => {
  it('непозначені теми невивчені, а основи позначених лишаються відкритими', () => {
    expect(findNotStudied(CHAIN, new Set([2]))).toEqual([3, 4]);
    expect(findNotStudied(CHAIN, new Set())).toEqual([1, 2, 3, 4]);
    expect(findNotStudied(CHAIN, all(CHAIN))).toEqual([]);
  });

  it('позначена тема отримує питання без позначених основ', () => {
    const notStudied = new Set(findNotStudied(CHAIN, new Set([3])));
    expect(nextStartTopic(CHAIN, { answers: [], notStudied }, all(CHAIN))).toBe(2);
  });

  it('уже підтверджену тему невивченою не вважає', () => {
    const topics = [topic(1, [], { confirmedLevel: 2 }), topic(2)];
    expect(findNotStudied(topics, new Set())).toEqual([2]);
  });

  it('межа питань залежить від відкритих тем і враховує вже надані відповіді', () => {
    expect(maxStartQuestions(CHAIN, evidence({}))).toBe(8);
    expect(maxStartQuestions(CHAIN, evidence({}, [3, 4]))).toBe(4);
    const skipped = { answers: [{ topicId: 4, isCorrect: true }], notStudied: new Set([4]) };
    expect(maxStartQuestions(CHAIN, skipped)).toBe(7);
    const many = Array.from({ length: 20 }, (_, index) => topic(index + 1));
    expect(maxStartQuestions(many, evidence({}))).toBe(MAX_START_QUESTIONS);
  });
});

describe('вибір теми', () => {
  const next = (topics: StartTopic[], given: StartEvidence, available = all(topics)) =>
    nextStartTopic(topics, given, available);

  it('починає з середини графа, а не з початку переліку', () => {
    expect(next(CHAIN, evidence({}))).toBe(2);
  });

  it('після успіху йде до складнішої теми, після помилок — до передумови', () => {
    expect(next(CHAIN, evidence({ 2: 2 }))).toBe(3);
    expect(next(CHAIN, evidence({ 2: 0 }))).toBe(1);
  });

  it('за рівної користі враховує вагу, потім ID', () => {
    expect(next([topic(1), topic(2, [], { skillWeight: 0.9 })], evidence({}))).toBe(2);
    expect(next([topic(2), topic(1)], evidence({}))).toBe(1);
  });

  it('спершу закінчує розпочату тему, якщо її не позначено «Не вивчав»', () => {
    const answers = [{ topicId: 4, isCorrect: true }];
    expect(next(CHAIN, { answers, notStudied: new Set() })).toBe(4);
    expect(next(CHAIN, { answers, notStudied: new Set([4]) })).toBe(2);
  });

  it('не питає про підтверджені, невивчені та теми без питань', () => {
    const topics = [topic(1, [], { confirmedLevel: 0 }), topic(2), topic(3), topic(4)];
    expect(next(topics, evidence({}, [2]), new Set([1, 2, 4]))).toBe(4);
    expect(next(topics, evidence({}, [2, 3, 4]))).toBeNull();
  });

  it('не перевищує ліміту питань і не дає темі одне питання', () => {
    const topics = Array.from({ length: 20 }, (_, index) => topic(index + 1));
    const answers: { topicId: number; isCorrect: boolean }[] = [];
    for (;;) {
      const topicId = next(topics, { answers, notStudied: new Set() });
      if (topicId === null) break;
      answers.push({ topicId, isCorrect: false });
    }
    expect(answers).toHaveLength(MAX_START_QUESTIONS);
    // «Не вивчав» посеред теми лишає непарну кількість відповідей.
    const odd = { answers: answers.slice(0, 23), notStudied: new Set([answers[22]!.topicId]) };
    expect(next(topics, odd)).toBeNull();
  });
});

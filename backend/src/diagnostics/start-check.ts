/**
 * ALG-05: коротка стартова перевірка всього профілю. Вибирає теми для питань і дає
 * попередні висновки. Підтвердженого рівня (ALG-02) вона не визначає.
 */

/** Верхня межа: 24 вистачає, щоб оцінити всі теми найбільшого профілю (17 тем). */
export const MAX_START_QUESTIONS = 24;
/** Питань на тему; складність дорівнює потрібному рівню. */
export const QUESTIONS_PER_TOPIC = 2;

export interface StartTopic {
  topicId: number;
  /** W_s — зафіксована вага навички. */
  skillWeight: number;
  /** R_i, 1–5 */
  requiredLevel: number;
  /** U_i, 0–5; null — не оцінено. */
  confirmedLevel: number | null;
  prerequisiteIds: readonly number[];
}

/** Відповіді стартової перевірки. */
export interface StartEvidence {
  answers: readonly { topicId: number; isCorrect: boolean }[];
  /** Теми, яких користувач не вивчав: не позначені на початку або пропущені. */
  notStudied: ReadonlySet<number>;
}

export type StartSignal =
  | 'NOT_STUDIED'
  /** Жодної правильної відповіді. */
  | 'WEAK'
  /** Одна правильна з двох. */
  | 'MIXED'
  | 'GOOD'
  /** Питань не було: залежну тему людина знає, тому перевірку відкладено. */
  | 'DEFERRED'
  /** Питань не було: спершу треба розібратися з передумовою. */
  | 'WAITING';

export interface StartResult {
  /** null — тему підтверджено повною перевіркою або про неї ще нічого не відомо. */
  signal: StartSignal | null;
  /** Для DEFERRED — тема, на яку спирається висновок. */
  deferredBy: number | null;
}

/** Передумови кожної теми разом із передумовами передумов. */
function collectAncestors(topics: readonly StartTopic[]): Map<number, Set<number>> {
  const byId = new Map(topics.map((topic) => [topic.topicId, topic]));
  const ancestors = new Map<number, Set<number>>();
  for (const { topicId } of topics) {
    const found = new Set<number>();
    const queue = [topicId];
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const prerequisite of byId.get(id)?.prerequisiteIds ?? []) {
        if (!found.has(prerequisite)) queue.push(prerequisite);
        found.add(prerequisite);
      }
    }
    ancestors.set(topicId, found);
  }
  return ancestors;
}

/**
 * Невивчені теми за позначками «вже вивчав». Основи позначеної теми лишаються відкритими,
 * навіть якщо їх не позначено: інакше сама тема чекала б на них і питань із неї не було б.
 */
export function findNotStudied(
  topics: readonly StartTopic[],
  studied: ReadonlySet<number>,
): number[] {
  const ancestors = collectAncestors(topics);
  const open = new Set([...studied].flatMap((id) => [id, ...(ancestors.get(id) ?? [])]));
  return topics
    .filter(({ topicId, confirmedLevel }) => confirmedLevel === null && !open.has(topicId))
    .map(({ topicId }) => topicId);
}

/** Скільки питань щонайбільше може бути в цій перевірці з урахуванням пропущених тем. */
export function maxStartQuestions(topics: readonly StartTopic[], evidence: StartEvidence): number {
  const { answers, notStudied } = evidence;
  const open = topics.filter((topic) => {
    return topic.confirmedLevel === null && !notStudied.has(topic.topicId);
  });
  const isOpen = (id: number) => open.some(({ topicId }) => topicId === id);
  const closedAnswers = answers.filter(({ topicId }) => !isOpen(topicId)).length;
  return Math.min(MAX_START_QUESTIONS, open.length * QUESTIONS_PER_TOPIC + closedAnswers);
}

/** Висновок лише за власними відповідями теми; null — їх ще не досить. */
function ownSignal(topicId: number, { answers, notStudied }: StartEvidence): StartSignal | null {
  if (notStudied.has(topicId)) return 'NOT_STUDIED';
  const own = answers.filter((answer) => answer.topicId === topicId);
  if (own.length < QUESTIONS_PER_TOPIC) return null;
  const correct = own.filter(({ isCorrect }) => isCorrect).length;
  if (correct === own.length) return 'GOOD';
  return correct === 0 ? 'WEAK' : 'MIXED';
}

/**
 * Попередній висновок для кожної теми профілю. Повна перевірка теми завжди важливіша
 * за стартову: вона замінює власний висновок теми й ті, що на нього спиралися.
 */
export function evaluateStartCheck(
  topics: readonly StartTopic[],
  evidence: StartEvidence,
): Map<number, StartResult> {
  const ancestors = collectAncestors(topics);
  const own = new Map(topics.map(({ topicId }) => [topicId, ownSignal(topicId, evidence)]));
  const isKnown = ({ topicId, confirmedLevel, requiredLevel }: StartTopic) =>
    confirmedLevel === null ? own.get(topicId) === 'GOOD' : confirmedLevel >= requiredLevel;
  const isBlocking = (topic: StartTopic) =>
    !isKnown(topic) && (topic.confirmedLevel !== null || own.get(topic.topicId) !== null);

  const ordered = topics.toSorted((a, b) => a.topicId - b.topicId);
  return new Map(
    ordered.map(({ topicId, confirmedLevel }): [number, StartResult] => {
      const signal = confirmedLevel === null ? own.get(topicId)! : null;
      if (confirmedLevel !== null || signal) return [topicId, { signal, deferredBy: null }];

      const support = ordered.find(
        (topic) => ancestors.get(topic.topicId)!.has(topicId) && isKnown(topic),
      );
      if (support) return [topicId, { signal: 'DEFERRED', deferredBy: support.topicId }];

      const isWaiting = ordered.some(
        (topic) => ancestors.get(topicId)!.has(topic.topicId) && isBlocking(topic),
      );
      return [topicId, { signal: isWaiting ? 'WAITING' : null, deferredBy: null }];
    }),
  );
}

/**
 * Тема наступного питання; null — перевірку завершено. Розпочату тему спершу закінчуємо.
 * Далі обираємо ту, що прояснить найбільше за будь-якої відповіді: до її ваги додаємо меншу
 * з двох сум — ваг невідомих передумов і ваг невідомих залежних тем.
 * available — теми, для яких вистачає питань потрібної складності.
 */
export function nextStartTopic(
  topics: readonly StartTopic[],
  evidence: StartEvidence,
  available: ReadonlySet<number>,
): number | null {
  const answered = evidence.answers.length;
  const last = evidence.answers.at(-1)?.topicId;
  const results = evaluateStartCheck(topics, evidence);
  const open = topics.filter(
    ({ topicId, confirmedLevel }) => confirmedLevel === null && !results.get(topicId)!.signal,
  );
  if (last !== undefined && open.some(({ topicId }) => topicId === last)) {
    const count = evidence.answers.filter(({ topicId }) => topicId === last).length;
    if (count < QUESTIONS_PER_TOPIC) return last;
  }
  if (answered + QUESTIONS_PER_TOPIC > MAX_START_QUESTIONS) return null;

  const ancestors = collectAncestors(topics);
  const sum = (items: readonly StartTopic[]) =>
    items.reduce((total, { skillWeight }) => total + skillWeight, 0);
  const score = ({ topicId, skillWeight }: StartTopic) => {
    const before = open.filter((topic) => ancestors.get(topicId)!.has(topic.topicId));
    const after = open.filter((topic) => ancestors.get(topic.topicId)!.has(topicId));
    // Похибка дробових сум не має порушувати рівність.
    return Math.round((skillWeight + Math.min(sum(before), sum(after))) * 1e9);
  };
  const [best] = open
    .filter(({ topicId }) => available.has(topicId))
    .map((topic) => ({ topicId: topic.topicId, score: score(topic) }))
    .toSorted((a, b) => b.score - a.score || a.topicId - b.topicId);
  return best?.topicId ?? null;
}

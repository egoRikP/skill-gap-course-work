import type { Level, SkillName } from '../market/types';

/** Профіль визначають професія та рівень. */
export interface ProfileRef {
  profession: { key: string; name: string };
  level: Level;
}

export const isSameProfile = (a: ProfileRef, b: ProfileRef | null) =>
  a.profession.key === b?.profession.key && a.level === b.level;

export interface CareerProfile extends ProfileRef {
  skills: string[];
  topicCount: number;
}

/** Ціль з архіву: останній період, коли вона була поточною. */
export interface PreviousGoal extends ProfileRef {
  selectedAt: string;
  archivedAt: string;
  /** null — не всі вимоги було виконано. */
  completedAt: string | null;
  topicCount: number;
  /** Скільки тем підтверджено на потрібному рівні зараз. */
  knownTopicCount: number;
}

export interface InitialTopic {
  key: string;
  name: string;
  skill: string;
  requiredLevel: number;
  /** null — не оцінено; 0 — оцінено, але рівень 1 не підтверджено. */
  confirmedLevel: number | null;
}

export interface SkillGapTopic extends InitialTopic {
  skillKey: string;
  /** null — розрив невідомий, бо тему не оцінено. */
  gap: number | null;
  priority: number;
  /** Наскільки зросте відповідність цілі, якщо підтвердити потрібний рівень, 0–1. */
  potential: number;
}

/** Вибірка, за якою під час публікації профілю зафіксовано частоти й ваги. */
export interface ProfileSample {
  size: number;
  /** За меншої вибірки вагу навички визначає лише експертна оцінка. */
  minSize: number;
  sources: string[];
  period: { from: string; to: string } | null;
}

export interface GoalSkill extends SkillName {
  /** Зафіксована частка вакансій із навичкою; null — невідома. */
  marketShare: number | null;
}

export interface SkillGap {
  profession: { key: string; name: string };
  level: Level;
  /** Q — частка ваги оцінених тем, 0–1. */
  coverage: number;
  /** C_min — підтверджена відповідність усьому профілю, 0–1. */
  confirmedMatch: number;
  sample: ProfileSample;
  /** За спаданням частоти. */
  skills: GoalSkill[];
  /** За спаданням пріоритету. */
  topics: SkillGapTopic[];
}

export interface CareerGoal {
  profession: { key: string; name: string };
  level: Level;
  selectedAt: string;
  /** Скільки тем у профілі загалом. */
  topicCount: number;
  initialTopics: InitialTopic[];
}

/** Попередній висновок стартової перевірки; підтвердженим рівнем він не є. */
export type StartSignal = 'NOT_STUDIED' | 'WEAK' | 'MIXED' | 'GOOD' | 'DEFERRED' | 'WAITING';

export interface RoadmapStep {
  topic: { key: string; name: string; skill: string };
  type: 'DIAGNOSTIC' | 'LEARNING';
  status: 'PENDING' | 'COMPLETED';
  targetLevel: number;
  confirmedLevel: number | null;
  /** null — висновку немає або рівень уже підтверджено. */
  signal: StartSignal | null;
  /** Для DEFERRED — назва теми, завдяки якій перевірку відкладено. */
  deferredBy: string | null;
  /** Теми з незавершеними кроками, після яких варто починати це навчання. */
  prerequisites: string[];
  priority: number;
  /** Місце серед незавершених кроків, від 1; null — крок завершено. */
  position: number | null;
  completedAt: string | null;
}

export interface Roadmap {
  profession: { key: string; name: string };
  level: Level;
  status: 'NOT_GENERATED' | 'ACTIVE' | 'COMPLETED';
  /** Чи пройдено стартову перевірку або оцінено початкову тему. */
  canGenerate: boolean;
  /** null — стартову перевірку ще не починали. */
  startCheck: { status: 'ACTIVE' | 'COMPLETED'; checkedTopics: number } | null;
  /** Незавершені кроки за порядком виконання, далі завершені. */
  steps: RoadmapStep[];
}

/** Стан переходу в «Мій розвиток» після стартової перевірки: показати одразу карту. */
export const SHOW_MAP = { showMap: true };

export interface LearningTopic {
  key: string;
  name: string;
  skill: string;
  step: Pick<RoadmapStep, 'type' | 'status' | 'signal' | 'deferredBy'>;
  requiredLevel: number;
  confirmedLevel: number | null;
  materials: {
    key: string;
    type: 'ARTICLE' | 'LINK';
    title: string;
    /** null для зовнішнього посилання. */
    body: string | null;
    url: string;
  }[];
}

import type { Level } from '../market/types';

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

export interface InitialTopic {
  key: string;
  name: string;
  skill: string;
  requiredLevel: number;
  /** null — не оцінено; 0 — оцінено, але рівень 1 не підтверджено. */
  confirmedLevel: number | null;
}

export interface SkillGapTopic extends InitialTopic {
  /** null — розрив невідомий, бо тему не оцінено. */
  gap: number | null;
  priority: number;
}

export interface SkillGap {
  profession: { key: string; name: string };
  level: Level;
  /** Q — частка ваги оцінених тем, 0–1. */
  coverage: number;
  /** C_min — підтверджена відповідність усьому профілю, 0–1. */
  confirmedMatch: number;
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

export interface RoadmapStep {
  topic: { key: string; name: string; skill: string };
  type: 'DIAGNOSTIC' | 'LEARNING';
  status: 'PENDING' | 'COMPLETED';
  targetLevel: number;
  confirmedLevel: number | null;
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
  /** Чи оцінено хоча б одну тему початкової діагностики. */
  canGenerate: boolean;
  /** Незавершені кроки за порядком виконання, далі завершені. */
  steps: RoadmapStep[];
}

export interface LearningTopic {
  key: string;
  name: string;
  skill: string;
  step: Pick<RoadmapStep, 'type' | 'status'>;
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

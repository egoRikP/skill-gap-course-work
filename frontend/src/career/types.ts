import type { Level } from '../market/types';

export interface CareerProfile {
  profession: { key: string; name: string };
  level: Level;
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
  initialTopics: InitialTopic[];
}

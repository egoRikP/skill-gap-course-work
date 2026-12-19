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

export interface CareerGoal {
  profession: { key: string; name: string };
  level: Level;
  selectedAt: string;
  initialTopics: InitialTopic[];
}

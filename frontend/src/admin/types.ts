import type { Level } from '../market/types';

export type ImportKind = 'content' | 'vacancies';

export interface ImportCounts {
  created: number;
  updated: number;
  unchanged: number;
}

export interface AdminProfile {
  profession: { key: string; name: string };
  level: Level;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string | null;
  sampleSize: number;
  issues: string[];
}

export interface ProfileList {
  profiles: AdminProfile[];
  /** За меншої вибірки ваги визначає лише експертна оцінка. */
  minSampleSize: number;
}

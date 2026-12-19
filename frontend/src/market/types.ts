export type Level = 'TRAINEE' | 'JUNIOR';

export interface ProfessionOption {
  key: string;
  name: string;
  levels: Level[];
  years: number[];
}

export interface SkillShare {
  key: string;
  name: string;
  vacancyCount: number;
  share: number;
}

export interface MarketAnalytics {
  sampleSize: number;
  minSampleSize: number;
  sources: string[];
  period: { from: string; to: string } | null;
  skills: SkillShare[];
}

export const LEVEL_NAMES: Record<Level, string> = { TRAINEE: 'Trainee', JUNIOR: 'Junior' };

export function analyticsPath(params: { profession: string; level: Level; year?: string }) {
  return `/market/analytics?${new URLSearchParams(params)}`;
}

export type Level = 'TRAINEE' | 'JUNIOR';

export interface ProfessionOption {
  key: string;
  name: string;
  levels: Level[];
  years: number[];
  /** Навички, які можна вибрати в пошуку. */
  skills: SkillName[];
  /** Профілі, які можна обрати ціллю; skills — ключі навичок, доступних для навчання. */
  profiles: { level: Level; skills: string[] }[];
}

export interface SkillName {
  key: string;
  name: string;
}

export interface SkillShare extends SkillName {
  vacancyCount: number;
  share: number;
}

export interface MarketAnalytics {
  sampleSize: number;
  minSampleSize: number;
  sources: string[];
  period: { from: string; to: string } | null;
  skills: SkillShare[];
  pairs: SkillCombination[];
  triples: SkillCombination[];
}

/** share — Support: частка вакансій, у яких згадано всі навички комбінації. */
export interface SkillCombination {
  skills: SkillName[];
  vacancyCount: number;
  share: number;
}

/** confidence — частка серед вакансій із вибраним набором, share — серед усіх. */
export interface CompanionSkill extends SkillShare {
  confidence: number;
}

export interface SkillSetAnalytics {
  sampleSize: number;
  minSampleSize: number;
  skills: SkillName[];
  vacancyCount: number;
  /** null — вибірка порожня. */
  share: number | null;
  companions: CompanionSkill[];
}

export interface SkillTrends {
  /** Вакансії з датою публікації, тобто сума N усіх років. */
  sampleSize: number;
  minSampleSize: number;
  sources: string[];
  period: { from: string; to: string } | null;
  undatedCount: number;
  skills: SkillName[];
  years: YearTrend[];
}

export interface YearTrend {
  year: number;
  sampleSize: number;
  /** Місяці 1–12, за які є дані. */
  coveredMonths: number[];
  isPartial: boolean;
  /** У порядку вибраних навичок. share: null — вакансій за рік немає, 0 — навичку не згадано. */
  skills: { key: string; vacancyCount: number; share: number | null }[];
}

export const LEVEL_NAMES: Record<Level, string> = { TRAINEE: 'Trainee', JUNIOR: 'Junior' };

interface SampleParams extends Record<string, string> {
  profession: string;
  level: Level;
}

export function analyticsPath(params: SampleParams) {
  return `/market/analytics?${new URLSearchParams(params)}`;
}

/** Без вибраних навичок сервер бере найчастіші. */
export function trendsPath({ profession, level }: SampleParams, skills: string[]) {
  const params = new URLSearchParams({ profession, level });
  if (skills.length > 0) params.set('skills', skills.join(','));
  return `/market/trends?${params}`;
}

export function combinationsPath(params: SampleParams, skills: string[]) {
  return `/market/combinations?${new URLSearchParams({ ...params, skills: skills.join(',') })}`;
}

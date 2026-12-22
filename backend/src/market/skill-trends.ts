/**
 * Частоти навичок за роками публікації. Роки й навички беруться лише з даних,
 * а кожен рік рахує та сама функція, що й загальну аналітику.
 */
import { countSkillFrequencies, type SampleVacancy } from './skill-weights.js';

export interface DatedVacancy extends SampleVacancy {
  /** Дата публікації в UTC; null — невідома. */
  publishedAt: Date | null;
}

export interface YearTrend {
  year: number;
  /** N року. */
  sampleSize: number;
  /** Місяці 1–12, за які є вакансії в наборі даних професії. */
  coveredMonths: number[];
  /** Дані є, але не за всі 12 місяців. */
  isPartial: boolean;
  /** share — null, якщо N = 0: частота невідома, а не нульова. */
  skills: { skill: string; vacancyCount: number; share: number | null }[];
}

/**
 * coverage — дати всіх опрацьованих вакансій професії, а не лише вибраного рівня: інакше
 * рідкісні вакансії рівня виглядали б як неповний рік. Роки без вакансій не пропускаються.
 */
export function calculateYearTrends(
  vacancies: readonly DatedVacancy[],
  coverage: readonly Date[],
  selected: readonly string[],
): YearTrend[] {
  if (coverage.length === 0) return [];
  const months = new Map<number, Set<number>>();
  for (const date of coverage) {
    const year = date.getUTCFullYear();
    months.set(year, (months.get(year) ?? new Set()).add(date.getUTCMonth() + 1));
  }

  const first = Math.min(...months.keys());
  const last = Math.max(...months.keys());
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const year = first + index;
    const { sampleSize, vacancyCounts } = countSkillFrequencies(
      vacancies.filter(({ publishedAt }) => publishedAt?.getUTCFullYear() === year),
    );
    const coveredMonths = [...(months.get(year) ?? [])].sort((a, b) => a - b);
    return {
      year,
      sampleSize,
      coveredMonths,
      isPartial: coveredMonths.length > 0 && coveredMonths.length < 12,
      skills: selected.map((skill) => {
        const vacancyCount = vacancyCounts.get(skill) ?? 0;
        return { skill, vacancyCount, share: sampleSize > 0 ? vacancyCount / sampleSize : null };
      }),
    };
  });
}

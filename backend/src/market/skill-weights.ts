/** ALG-01: ринкові частоти й комбіновані ваги навичок. */

/** Менша вибірка не впливає на вагу: евристичний поріг, а не статистична гарантія. */
export const MIN_SAMPLE_SIZE = 30;

export interface SampleVacancy {
  skills: readonly string[];
  skillsProcessed: boolean;
}

export interface SkillFrequencies {
  /** N — кількість успішно опрацьованих вакансій, зокрема без жодної навички. */
  sampleSize: number;
  /** n_s — кількість вакансій, у яких є навичка. */
  vacancyCounts: Map<string, number>;
}

export interface SkillWeight {
  skill: string;
  /** n_s */
  vacancyCount: number;
  /** D_s; null, якщо вибірка порожня: частота невідома, а не нульова. */
  marketShare: number | null;
  /** E_s */
  expertWeight: number;
  /** W_s */
  weight: number;
}

/** Вакансії на вході мають бути унікальними; повтор навички в межах вакансії не враховується. */
export function countSkillFrequencies(vacancies: readonly SampleVacancy[]): SkillFrequencies {
  const processed = vacancies.filter((vacancy) => vacancy.skillsProcessed);
  const vacancyCounts = new Map<string, number>();
  for (const vacancy of processed) {
    for (const skill of new Set(vacancy.skills)) {
      vacancyCounts.set(skill, (vacancyCounts.get(skill) ?? 0) + 1);
    }
  }
  return { sampleSize: processed.length, vacancyCounts };
}

export function calculateSkillWeights(
  { sampleSize, vacancyCounts }: SkillFrequencies,
  expertWeights: readonly { skill: string; expertWeight: number }[],
): SkillWeight[] {
  return expertWeights.map(({ skill, expertWeight }) => {
    const vacancyCount = vacancyCounts.get(skill) ?? 0;
    const marketShare = sampleSize > 0 ? vacancyCount / sampleSize : null;
    const weight =
      marketShare === null || sampleSize < MIN_SAMPLE_SIZE
        ? expertWeight
        : 0.5 * marketShare + 0.5 * expertWeight;
    return { skill, vacancyCount, marketShare, expertWeight, weight };
  });
}

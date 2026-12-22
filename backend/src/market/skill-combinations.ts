/**
 * Спільні згадки навичок у вакансіях. Перелік навичок береться лише з вибірки,
 * тому розрахунки не залежать від каталогу. На ваги ALG-01 не впливають.
 */
import type { SampleVacancy } from './skill-weights.js';

export interface SkillCombination {
  /** Навички за спаданням власної частоти. */
  skills: string[];
  vacancyCount: number;
  /** Support — частка від усіх опрацьованих вакансій. */
  share: number;
}

export interface CompanionSkill {
  skill: string;
  /** Вакансії, де є і весь набір, і ця навичка. */
  vacancyCount: number;
  /** Confidence(набір → навичка) — частка серед вакансій із набором. */
  confidence: number;
  /** Частка серед усіх вакансій; без неї висока Confidence поширеної навички вводить в оману. */
  share: number;
}

export interface SkillSetStats {
  sampleSize: number;
  vacancyCount: number;
  /** Support набору; null, якщо вибірка порожня: частка невідома, а не нульова. */
  share: number | null;
  /** Порожньо, якщо набір не трапляється: Confidence тоді не визначена. */
  companions: CompanionSkill[];
}

/** Одиничний збіг — ще не поширена комбінація. */
const MIN_COMBINATION_COUNT = 2;

/** Унікальні навички кожної опрацьованої вакансії; порожні переліки входять до N. */
function processedSkillSets(vacancies: readonly SampleVacancy[]): Set<string>[] {
  return vacancies.filter((v) => v.skillsProcessed).map((v) => new Set(v.skills));
}

function countSkills(skillSets: readonly Set<string>[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const skills of skillSets) {
    for (const skill of skills) counts.set(skill, (counts.get(skill) ?? 0) + 1);
  }
  return counts;
}

/** За спаданням частоти, однакові — за ключем, щоб порядок був сталим. */
function byCount(counts: ReadonlyMap<string, number>) {
  return (a: string, b: string) =>
    (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || (a < b ? -1 : a > b ? 1 : 0);
}

/** Найпоширеніші комбінації рівно з size навичок. */
export function rankCombinations(
  vacancies: readonly SampleVacancy[],
  size: number,
  limit: number,
): SkillCombination[] {
  const skillSets = processedSkillSets(vacancies);
  const totals = countSkills(skillSets);
  const order = [...totals.keys()].sort(byCount(totals));
  const rank = new Map(order.map((skill, index) => [skill, index]));

  // Комбінацію задають місця навичок у рейтингу, тож ключ однаковий для будь-якого порядку.
  const counts = new Map<string, number>();
  for (const skills of skillSets) {
    const ranks = [...skills].map((skill) => rank.get(skill)!).sort((a, b) => a - b);
    for (const combination of combinationsOf(ranks, size)) {
      const key = combination.join(',');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return [...counts]
    .filter(([, count]) => count >= MIN_COMBINATION_COUNT)
    .map(([key, vacancyCount]) => ({ ranks: key.split(',').map(Number), vacancyCount }))
    .sort((a, b) => b.vacancyCount - a.vacancyCount || compareRanks(a.ranks, b.ranks))
    .slice(0, limit)
    .map(({ ranks, vacancyCount }) => ({
      skills: ranks.map((index) => order[index]!),
      vacancyCount,
      share: vacancyCount / skillSets.length,
    }));
}

/** Support набору та Confidence усіх навичок, які трапляються разом із ним. */
export function describeSkillSet(
  vacancies: readonly SampleVacancy[],
  selected: readonly string[],
): SkillSetStats {
  const skillSets = processedSkillSets(vacancies);
  const sampleSize = skillSets.length;
  const matching = skillSets.filter((skills) => selected.every((skill) => skills.has(skill)));
  const totals = countSkills(skillSets);
  const together = countSkills(matching);
  for (const skill of selected) together.delete(skill);

  return {
    sampleSize,
    vacancyCount: matching.length,
    share: sampleSize > 0 ? matching.length / sampleSize : null,
    companions: [...together.keys()].sort(byCount(together)).map((skill) => ({
      skill,
      vacancyCount: together.get(skill)!,
      confidence: together.get(skill)! / matching.length,
      share: totals.get(skill)! / sampleSize,
    })),
  };
}

function* combinationsOf(items: readonly number[], size: number, start = 0): Generator<number[]> {
  if (size === 0) {
    yield [];
    return;
  }
  for (let i = start; i <= items.length - size; i++) {
    for (const rest of combinationsOf(items, size - 1, i + 1)) yield [items[i]!, ...rest];
  }
}

function compareRanks(a: readonly number[], b: readonly number[]): number {
  const index = a.findIndex((rank, i) => rank !== b[i]);
  return index === -1 ? 0 : a[index]! - b[index]!;
}

const pluralRules = new Intl.PluralRules('uk');
const numberFormat = new Intl.NumberFormat('uk');
const percentFormat = new Intl.NumberFormat('uk', { style: 'percent' });
const frequencyFormat = new Intl.NumberFormat('uk', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const monthFormat = new Intl.DateTimeFormat('uk', { month: 'long', timeZone: 'UTC' });
const listFormat = new Intl.ListFormat('uk');
const dateFormat = new Intl.DateTimeFormat('uk', { dateStyle: 'long' });

/** Форми іменника для 1, 2 і 5, наприклад ['навичка', 'навички', 'навичок']. */
type NounForms = [one: string, few: string, many: string];

export function formatCount(count: number, [one, few, many]: NounForms): string {
  const rule = pluralRules.select(count);
  return `${formatNumber(count)} ${rule === 'one' ? one : rule === 'few' ? few : many}`;
}

export function formatVacancies(count: number): string {
  return formatCount(count, ['вакансія', 'вакансії', 'вакансій']);
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Пріоритет теми або кроку, до сотих. */
export function formatPriority(priority: number): string {
  return formatNumber(Math.round(priority * 100) / 100);
}

/** Частку 0–1 показує цілими відсотками. */
export function formatShare(share: number): string {
  return percentFormat.format(share);
}

/** Частота до десятих відсотка. Округлення не видає рідкісне за відсутнє, а неповне — за повне. */
export function formatFrequency(share: number): string {
  if (share > 0 && share < 0.0005) return '<0,1%';
  if (share < 1 && share >= 0.9995) return '>99,9%';
  // Однакова кількість знаків вирівнює стовпці; 0% і 100% — точні значення.
  return share === 0 || share === 1 ? formatShare(share) : frequencyFormat.format(share);
}

/** «React і TypeScript» */
export function formatList(items: string[]): string {
  return listFormat.format(items);
}

export function formatDate(date: Date): string {
  return dateFormat.format(date);
}

/** Місяці РРРР-ММ: «січень 2020 – вересень 2023». */
export function formatPeriod({ from, to }: { from: string; to: string }): string {
  return from === to ? formatMonth(from) : `${formatMonth(from)} – ${formatMonth(to)}`;
}

function formatMonth(month: string): string {
  return `${monthFormat.format(new Date(`${month}-01T00:00:00Z`))} ${month.slice(0, 4)}`;
}

/** Місяці 1–12: «січень – вересень», а з пропусками — «5 із 12 місяців». */
export function formatMonths(months: number[]): string {
  const [first, last] = [months[0]!, months.at(-1)!];
  if (last - first + 1 !== months.length) return `${months.length} із 12 місяців`;
  const name = (month: number) => monthFormat.format(new Date(Date.UTC(2000, month - 1)));
  return first === last ? name(first) : `${name(first)} – ${name(last)}`;
}

const SOURCE_NAMES: Record<string, string> = {
  'djinni-recruitment-english': 'Djinni',
  'stapply-job-postings': 'Stapply',
};

export const formatSources = (sources: string[]) =>
  sources.map((source) => SOURCE_NAMES[source] ?? source).join(', ');

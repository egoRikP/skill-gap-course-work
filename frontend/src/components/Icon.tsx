/** Контурні іконки 24×24; декоративні, тому приховані від скринрідерів. */
const PATHS = {
  alert:
    'M10.3 3.9 2.6 18a2 2 0 0 0 1.75 3h15.3a2 2 0 0 0 1.75-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4m0 4h.01',
  arrow: 'M5 12h14m-7-7 7 7-7 7',
  checklist:
    'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm7 2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2m1 10 2 2 4-4',
  close: 'm6 6 12 12M18 6 6 18',
  compare: 'M6 3v12m12 6V9M3 6l3-3 3 3m6 12 3 3 3-3M6 15h4a3 3 0 0 0 3-3V9m5 0h-4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  route:
    'M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 18h6.5a3.5 3.5 0 0 0 0-7h-7a2.5 2.5 0 0 1 0-5H15',
  search: 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm2 9-4-4',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

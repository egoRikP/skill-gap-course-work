/** Контурні іконки 24×24; декоративні, тому приховані від скринрідерів. */
const PATHS = {
  alert:
    'M10.3 3.9 2.6 18a2 2 0 0 0 1.75 3h15.3a2 2 0 0 0 1.75-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4m0 4h.01',
  arrow: 'M5 12h14m-7-7 7 7-7 7',
  book: 'M12 6.5C10 5 7 4.5 3 5v14c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5zm0 0v14',
  calendar:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm11-2v4M8 3v4M3 10h18',
  chart: 'M3 3v18h18M8 16v-5m5 5V5m5 11v-8',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  checklist:
    'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm7 2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2m1 10 2 2 4-4',
  close: 'm6 6 12 12M18 6 6 18',
  compare: 'M6 3v12m12 6V9M3 6l3-3 3 3m6 12 3 3 3-3M6 15h4a3 3 0 0 0 3-3V9m5 0h-4',
  database:
    'M20 5c0 1.66-3.58 3-8 3S4 6.66 4 5s3.58-3 8-3 8 1.34 8 3zM4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3',
  down: 'm7 10 5 5 5-5',
  files: 'M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13 2v7h7M8 13h8M8 17h5',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2l3-7h14l3 7v7H2v-7',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9-1v5m0-8h.01',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9',
  menu: 'M4 6h16M4 12h16M4 18h16',
  printer:
    'M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z',
  reset: 'M3 12a9 9 0 1 1 2.63 6.37M3 12V5m0 7h7',
  route:
    'M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 18h6.5a3.5 3.5 0 0 0 0-7h-7a2.5 2.5 0 0 1 0-5H15',
  search: 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm2 9-4-4',
  settings: 'M4 7h9m5 0h2M4 17h2m5 0h9M18 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zm-7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  target:
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-4 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0zm-4 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0z',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM5 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1',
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

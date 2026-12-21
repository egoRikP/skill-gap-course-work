import { Link, Outlet, useLocation } from 'react-router';
import { NARROW_WRAP } from './Layout';

const TABS = [
  { to: '/goal', label: 'Огляд' },
  { to: '/goal/diagnostics', label: 'Діагностика' },
  { to: '/goal/skill-gap', label: 'Прогалини' },
  { to: '/goal/roadmap', label: 'Roadmap' },
];

/** Вкладка сторінки; тема та її практика належать до Roadmap. */
const tabOf = (pathname: string) =>
  pathname.startsWith('/goal/topics/') ? '/goal/roadmap' : pathname.replace(/\/$/, '');

/** Спільні вкладки сторінок /goal. */
export function GoalLayout() {
  const { pathname } = useLocation();
  const active = tabOf(pathname);
  return (
    <>
      <div className="border-b border-line bg-surface print:hidden">
        <nav
          aria-label="Розділи розвитку"
          className={`${NARROW_WRAP} grid grid-cols-2 gap-1 py-2 sm:flex sm:gap-2`}
        >
          {TABS.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              aria-current={to !== active ? undefined : pathname.startsWith(to) ? 'page' : 'true'}
              className={`inline-flex min-h-11 items-center justify-center rounded-control px-4 text-sm hover:bg-tint hover:text-primary ${
                to === active ? 'bg-tint font-semibold text-primary' : 'font-medium text-muted'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <Outlet />
    </>
  );
}

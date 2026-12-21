import { Link } from 'react-router';
import { Icon } from './Icon';

/** Повернення на сторінку вищого рівня. */
export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link
      to={to}
      className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-strong hover:text-primary"
    >
      <Icon name="arrow" className="size-4 rotate-180" /> {children}
    </Link>
  );
}

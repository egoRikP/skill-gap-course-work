import type { ReactNode } from 'react';
import { formatPriority } from '../format';

interface PriorityDetailsProps {
  topics: { key: string; name: string; priority: number }[];
  /** Що враховує пріоритет. */
  children: ReactNode;
}

/** Числа пріоритету для тих, кому цікаво, звідки порядок; у друці вони стоять біля тем. */
export function PriorityDetails({ topics, children }: PriorityDetailsProps) {
  return (
    <details className="border-t border-line text-sm print:hidden">
      <summary className="cursor-pointer px-5 py-3 font-semibold hover:text-primary sm:px-6">
        Чому такий порядок
      </summary>
      <div className="grid gap-3 px-5 pb-4 sm:px-6">
        <p className="text-muted">{children}</p>
        <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          {topics.map(({ key, name, priority }) => (
            <div key={key} className="contents">
              <dt className="min-w-0 break-words">{name}</dt>
              <dd className="text-right font-semibold tabular-nums">{formatPriority(priority)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}

/** Пріоритет теми лише для друкованого звіту. */
export function PrintedPriority({ priority }: { priority: number }) {
  return (
    <p className="hidden text-sm text-muted print:block">Пріоритет {formatPriority(priority)}</p>
  );
}

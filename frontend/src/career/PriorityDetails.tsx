import { formatPriority } from '../format';

interface PriorityDetailsProps {
  topics: { key: string; name: string; priority: number }[];
}

/** Звідки порядок карти; числа — лише для тих, хто відкрив пояснення. */
export function PriorityDetails({ topics }: PriorityDetailsProps) {
  return (
    <details className="text-sm text-muted print:hidden">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold hover:text-primary">
        Чому такий порядок?
      </summary>
      <div className="grid gap-3">
        <p className="max-w-2xl">
          Порядок рекомендований, почати можна з будь-якої теми. Першими стоять теми, важливіші для
          вашої цілі, та більші прогалини. Тему, на яку спираються інші, ставимо раніше за них.
          Теми, які ви за стартовою перевіркою, схоже, знаєте, — у кінці. Важливість — це вага
          навички: частота у вакансіях та експертна оцінка порівну, а якщо вакансій замало, лише
          експертна оцінка. Що більше число, то вищий пріоритет теми.
        </p>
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

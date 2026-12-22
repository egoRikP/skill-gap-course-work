import { formatShare } from '../format';

interface BarProps {
  share: number;
  className?: string;
  fillClassName?: string;
  trackClassName?: string;
}

/** Смуга частоти; точне значення завжди має бути поруч текстом. */
export function Bar({
  share,
  className = 'h-2.5',
  fillClassName = 'bg-primary',
  trackClassName = 'bg-track',
}: BarProps) {
  return (
    <span
      aria-hidden="true"
      className={`block min-w-0 flex-1 overflow-hidden rounded-full ${className} ${trackClassName}`}
    >
      <span
        className={`block h-full rounded-full ${fillClassName}`}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  );
}

/** Смуга зі значенням у цілих відсотках. */
export function ShareBar({ share }: { share: number }) {
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <Bar share={share} />
      <span className="w-11 text-right font-semibold tabular-nums">{formatShare(share)}</span>
    </div>
  );
}

export function SkeletonBar({ className = '' }: { className?: string }) {
  return <span className={`block h-3 animate-pulse rounded bg-line ${className}`} />;
}

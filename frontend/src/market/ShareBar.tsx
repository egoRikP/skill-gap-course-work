import { formatFrequency } from '../format';

/** Смуга частоти; точне значення завжди поруч текстом. */
export function ShareBar({ share }: { share: number }) {
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <div
        aria-hidden="true"
        className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-track"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
      </div>
      <span className="w-11 text-right font-semibold tabular-nums">{formatFrequency(share)}</span>
    </div>
  );
}

export function SkeletonBar({ className = '' }: { className?: string }) {
  return <span className={`block h-3 animate-pulse rounded bg-line ${className}`} />;
}

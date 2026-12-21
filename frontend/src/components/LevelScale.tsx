const LEVELS = [1, 2, 3, 4, 5];

const SEGMENT = 'w-full max-w-8 rounded-full';
const CONFIRMED = 'bg-primary';
const REQUIRED = 'border-[1.5px] border-primary bg-surface';
// Тонка риска: заповненою на вигляд має бути лише підтверджена поділка.
const UNNEEDED = 'h-0.5 bg-line';

interface LevelScaleProps {
  /** null — не оцінено; 0 — рівень 1 не підтверджено. */
  current: number | null;
  required?: number;
  /** Стан «Не оцінено» вже підписано поруч. */
  hasStatus?: boolean;
}

/** Шкала рівня знань; поруч завжди текст, тому сама шкала прихована від скринрідерів. */
export function LevelScale({ current, required, hasStatus = false }: LevelScaleProps) {
  const isSatisfied = current !== null && required !== undefined && current >= required;
  const look = (level: number) => {
    if (current !== null && level <= current) {
      return `h-2 ${isSatisfied ? 'bg-success' : CONFIRMED}`;
    }
    if (current === null && level <= (required ?? LEVELS.length)) {
      return 'h-2 border border-dashed border-control';
    }
    return level <= (required ?? 0) ? `h-2 ${REQUIRED}` : UNNEEDED;
  };
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-semibold">
        {current !== null && `Ваш рівень: ${current}`}
        {current === null && !hasStatus && <span className="text-muted">Не оцінено</span>}
        {required !== undefined && (
          <span className="font-normal text-muted">
            {current === null && hasStatus ? 'Потрібен рівень' : ' · потрібен'} {required}
          </span>
        )}
      </p>
      <div aria-hidden="true" className="flex h-2 items-center gap-1">
        {LEVELS.map((level) => (
          <span key={level} className={`${SEGMENT} ${look(level)}`} />
        ))}
      </div>
    </div>
  );
}

/** Пояснення поділок для переліків зі шкалами. */
export function LevelLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={`h-2 w-5 rounded-full ${CONFIRMED}`} />
        підтверджено
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-5 rounded-full bg-success" />
        вимогу виконано
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={`h-2 w-5 rounded-full ${REQUIRED}`} />
        ще потрібно
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="h-2 w-5 rounded-full border border-dashed border-control"
        />
        рівень невідомий, це не 0
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={`w-5 rounded-full ${UNNEEDED}`} />
        для цілі не потрібно
      </span>
    </p>
  );
}

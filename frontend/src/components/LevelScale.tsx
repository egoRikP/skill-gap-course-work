const LEVELS = [1, 2, 3, 4, 5];

interface LevelScaleProps {
  /** null — не оцінено; 0 — рівень 1 не підтверджено. */
  current: number | null;
  required?: number;
}

/** Шкала рівня знань; поруч завжди текст, тому сама шкала прихована від скринрідерів. */
export function LevelScale({ current, required }: LevelScaleProps) {
  const color = (level: number) => {
    if (current === null) return 'border border-dashed border-control';
    if (level <= current) return 'bg-primary';
    return level <= (required ?? 0) ? 'bg-gap' : 'bg-track';
  };
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-semibold">
        {current === null ? (
          <span className="text-muted">Не оцінено</span>
        ) : (
          <>
            Рівень {current}
            {required !== undefined && (
              <span className="font-normal text-muted"> / потрібен {required}</span>
            )}
          </>
        )}
      </p>
      <div aria-hidden="true" className="flex gap-1">
        {LEVELS.map((level) => (
          <span key={level} className={`h-2 w-full max-w-8 rounded-full ${color(level)}`} />
        ))}
      </div>
    </div>
  );
}

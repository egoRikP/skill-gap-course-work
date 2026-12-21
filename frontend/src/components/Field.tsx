import { useId, useState, type ComponentProps } from 'react';

interface FieldProps extends ComponentProps<'input'> {
  label: string;
  hint?: string;
  error?: string;
}

export function Field({ label, hint, error, type, ...props }: FieldProps) {
  const id = useId();
  const [isRevealed, setIsRevealed] = useState(false);
  const isPassword = type === 'password';
  const note = error ?? hint;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && isRevealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`min-h-11 w-full rounded-control border bg-surface px-3 py-2 text-base placeholder:text-muted focus-visible:border-primary focus-visible:outline-1 focus-visible:outline-offset-0 ${
            isPassword ? 'pr-28' : ''
          } ${error ? 'border-danger' : 'border-control'}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={isRevealed ? 'Приховати пароль' : 'Показати пароль'}
            onClick={() => setIsRevealed(!isRevealed)}
            className="absolute inset-y-px right-px rounded-r-[calc(var(--radius-control)-1px)] px-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 text-sm font-medium text-primary hover:bg-tint"
          >
            {isRevealed ? 'Приховати' : 'Показати'}
          </button>
        )}
      </div>
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'text-danger' : 'text-muted'}`}>
          {note}
        </p>
      )}
    </div>
  );
}

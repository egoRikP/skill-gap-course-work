import { useId } from 'react';
import { Icon } from './Icon';

interface SelectProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Пояснення під полем, наприклад чому воно неактивне. */
  hint?: string;
}

export function Select({ label, value, options, onChange, disabled, hint }: SelectProps) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-11 w-full cursor-pointer appearance-none truncate rounded-control border border-control bg-surface py-2 pr-9 pl-3 text-base focus-visible:border-primary focus-visible:outline-1 focus-visible:outline-offset-0 disabled:cursor-default disabled:border-line disabled:bg-track disabled:text-muted-strong disabled:opacity-100 sm:text-sm"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon
          name="down"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        />
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

import { Icon } from './Icon';
import type { ComboboxOption } from './useCombobox';

interface ComboboxListProps<Option extends ComboboxOption> {
  /** id поля; перелік пов'язано з ним. */
  id: string;
  label: string;
  isOpen: boolean;
  options: Option[];
  active: Option | undefined;
  /** Поточне значення поля з одним вибором. */
  selectedKey?: string;
  emptyText: string;
  optionId: (key: string) => string;
  onSelect: (option: Option) => void;
}

/** Випадаючий перелік для useCombobox; батьківський блок має бути relative. */
export function ComboboxList<Option extends ComboboxOption>({
  id,
  label,
  isOpen,
  options,
  active,
  selectedKey,
  emptyText,
  optionId,
  onSelect,
}: ComboboxListProps<Option>) {
  return (
    <div
      hidden={!isOpen}
      // Натискання в переліку не має забирати фокус із поля.
      onMouseDown={(event) => event.preventDefault()}
      className="absolute inset-x-0 top-full z-[5] mt-1 max-h-72 overflow-y-auto rounded-control border border-line bg-surface p-1"
    >
      <ul id={`${id}-list`} role="listbox" aria-label={label}>
        {options.map((option) => (
          <li
            key={option.key}
            id={optionId(option.key)}
            role="option"
            aria-selected={option === active}
            onClick={() => onSelect(option)}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-control px-3 text-sm font-medium hover:bg-tint aria-selected:bg-tint aria-selected:text-primary"
          >
            {option.name}
            {option.key === selectedKey && <Icon name="check" className="size-4 text-primary" />}
          </li>
        ))}
      </ul>
      <p role="status" className={options.length === 0 ? 'px-3 py-2.5 text-sm text-muted' : ''}>
        {isOpen && options.length === 0 && emptyText}
      </p>
    </div>
  );
}

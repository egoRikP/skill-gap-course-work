import { useState } from 'react';
import { ComboboxList } from './ComboboxList';
import { Icon } from './Icon';
import { useCombobox, type ComboboxOption } from './useCombobox';

interface ComboboxProps<Option extends ComboboxOption> {
  label: string;
  value: Option;
  options: Option[];
  emptyText: string;
  onChange: (option: Option) => void;
}

/** Вибір одного значення з пошуком. Незавершене введення повертається до поточного значення. */
export function Combobox<Option extends ComboboxOption>({
  label,
  value,
  options,
  emptyText,
  onChange,
}: ComboboxProps<Option>) {
  // null — користувач нічого не вводить, у полі поточне значення.
  const [draft, setDraft] = useState<string | null>(null);
  const { id, inputProps, onType, listProps } = useCombobox({
    options,
    query: draft ?? '',
    setQuery: (query) => setDraft(query || null),
    onSelect: onChange,
  });

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        />
        <input
          {...inputProps}
          value={draft ?? value.name}
          onChange={(event) => {
            onType(event.target.value);
            // Стерте поле лишається порожнім, доки фокус у ньому.
            setDraft(event.target.value);
          }}
          onFocus={(event) => event.target.select()}
          onBlur={() => {
            inputProps.onBlur();
            setDraft(null);
          }}
          className="min-h-11 w-full truncate rounded-control border border-control bg-surface py-2 pr-9 pl-9 text-base focus-visible:border-primary focus-visible:outline-1 focus-visible:outline-offset-0 sm:text-sm"
        />
        <Icon
          name="down"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        />
        <ComboboxList {...listProps} label={label} selectedKey={value.key} emptyText={emptyText} />
      </div>
    </div>
  );
}

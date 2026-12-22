import { useId, useState, type KeyboardEvent } from 'react';

export interface ComboboxOption {
  key: string;
  name: string;
}

/** «nodejs» і «Node.js» — той самий запит. */
const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

interface ComboboxParams<Option extends ComboboxOption> {
  options: Option[];
  /** Введений текст; порожній не звужує переліку. */
  query: string;
  setQuery: (query: string) => void;
  onSelect: (option: Option) => void;
  /** Клавіші, які перелік не обробив. */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/** Поле з автодоповненням за шаблоном WAI-ARIA combobox: фокус завжди лишається в полі. */
export function useCombobox<Option extends ComboboxOption>({
  options,
  query,
  setQuery,
  onSelect,
  onKeyDown,
}: ComboboxParams<Option>) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const matches = options.filter(({ name }) => normalize(name).includes(normalize(query)));
  const active = isOpen ? matches[activeIndex] : undefined;
  const optionId = (key: string) => `${id}-${key}`;

  const close = () => {
    setIsOpen(false);
    setActiveIndex(-1);
  };
  const select = (option: Option) => {
    onSelect(option);
    setQuery('');
    close();
  };
  const moveTo = (index: number) => {
    setIsOpen(true);
    const option = matches[index];
    if (!option) return;
    setActiveIndex(index);
    document.getElementById(optionId(option.key))?.scrollIntoView({ block: 'nearest' });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveTo(isOpen ? (activeIndex + 1) % matches.length : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveTo(isOpen && activeIndex > 0 ? activeIndex - 1 : matches.length - 1);
    } else if (event.key === 'Enter') {
      // Без стрілок Enter вибирає перший збіг, але лише якщо щось введено.
      const choice = active ?? (normalize(query) ? matches[0] : undefined);
      if (choice) select(choice);
    } else if (event.key === 'Escape') {
      if (isOpen) close();
      else setQuery('');
    } else {
      onKeyDown?.(event);
    }
  };

  return {
    id,
    inputProps: {
      id,
      role: 'combobox',
      autoComplete: 'off',
      'aria-autocomplete': 'list',
      'aria-expanded': isOpen,
      'aria-controls': `${id}-list`,
      'aria-activedescendant': active && optionId(active.key),
      onClick: () => setIsOpen(true),
      onBlur: close,
      onKeyDown: handleKeyDown,
    } as const,
    onType: (value: string) => {
      setQuery(value);
      setIsOpen(true);
      setActiveIndex(-1);
    },
    listProps: { id, isOpen, options: matches, active, optionId, onSelect: select },
  };
}

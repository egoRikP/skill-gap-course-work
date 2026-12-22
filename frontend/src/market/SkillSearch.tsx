import { useRef, useState, type RefObject } from 'react';
import { ComboboxList } from '../components/ComboboxList';
import { Icon } from '../components/Icon';
import { useCombobox } from '../components/useCombobox';
import type { SkillName } from './types';

interface SkillSearchProps {
  skills: SkillName[];
  selected: SkillName[];
  onChange: (selected: SkillName[]) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

/** Пошук із множинним вибором; вибрані технології показано в самому полі. */
export function SkillSearch({ skills, selected, onChange, inputRef }: SkillSearchProps) {
  const field = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const remove = (key: string) => {
    onChange(selected.filter((skill) => skill.key !== key));
    inputRef.current?.focus();
  };
  const { id, inputProps, onType, listProps } = useCombobox({
    options: skills.filter(({ key }) => !selected.some((skill) => skill.key === key)),
    query,
    setQuery,
    onSelect: (skill) => onChange([...selected, skill]),
    onKeyDown: (event) => {
      const last = selected.at(-1);
      if (event.key === 'Backspace' && !query && last) remove(last.key);
    },
  });

  return (
    <div className="relative">
      <div
        ref={field}
        onClick={(event) => {
          if (event.target === field.current) inputRef.current?.focus();
        }}
        className="flex min-h-12 cursor-text flex-wrap items-center gap-1.5 rounded-control border border-control bg-surface py-1.5 pr-2 pl-3 focus-within:border-primary focus-within:outline-1 focus-within:outline-primary"
      >
        <Icon name="search" className="size-4.5 text-muted" />
        {selected.length > 0 && (
          <ul aria-label="Вибрані технології" className="contents">
            {selected.map(({ key, name }) => (
              <li
                key={key}
                className="flex items-center rounded-control bg-tint text-sm font-semibold text-primary"
              >
                <span className="pl-2.5">{name}</span>
                <button
                  type="button"
                  aria-label={`Прибрати ${name}`}
                  onClick={() => remove(key)}
                  className="grid size-8 place-items-center rounded-control hover:text-primary-hover focus-visible:outline-2 focus-visible:-outline-offset-2"
                >
                  <Icon name="close" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          {...inputProps}
          ref={inputRef}
          aria-label="Пошук технологій"
          aria-describedby={selected.length === 0 ? `${id}-hint` : undefined}
          value={query}
          placeholder={selected.length === 0 ? 'Наприклад, React' : 'Додати технологію…'}
          onChange={(event) => onType(event.target.value)}
          className="min-h-8 min-w-36 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm"
        />
      </div>
      <ComboboxList
        {...listProps}
        label="Технології"
        emptyText={query ? 'Такої технології у вибірці немає' : 'Усі технології вже вибрано'}
      />
      {selected.length === 0 && (
        <p id={`${id}-hint`} className="mt-2 text-sm text-muted">
          Виберіть одну або кілька технологій, щоб побачити, як часто їх згадують і що згадують
          разом із ними.
        </p>
      )}
    </div>
  );
}

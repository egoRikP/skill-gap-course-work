import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import type { SkillName } from './types';

interface SkillSearchProps {
  skills: SkillName[];
  selected: SkillName[];
  onChange: (selected: SkillName[]) => void;
}

/** «nodejs» і «Node.js» — той самий запит. */
const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Пошук із множинним вибором за шаблоном WAI-ARIA combobox: фокус лишається в полі. */
export function SkillSearch({ skills, selected, onChange }: SkillSearchProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const options = skills.filter(
    ({ key, name }) =>
      !selected.some((skill) => skill.key === key) && normalize(name).includes(normalize(query)),
  );
  const active = isOpen ? options[activeIndex] : undefined;
  const optionId = (key: string) => `${id}-${key}`;

  const close = () => {
    setIsOpen(false);
    setActiveIndex(-1);
  };
  const add = (skill: SkillName) => {
    onChange([...selected, skill]);
    setQuery('');
    close();
  };
  const remove = (key: string) => {
    onChange(selected.filter((skill) => skill.key !== key));
    input.current?.focus();
  };
  const moveTo = (index: number) => {
    const option = options[index];
    if (!option) return;
    setIsOpen(true);
    setActiveIndex(index);
    document.getElementById(optionId(option.key))?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      moveTo(isOpen ? (activeIndex + 1) % options.length : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      moveTo(isOpen && activeIndex > 0 ? activeIndex - 1 : options.length - 1);
    } else if (event.key === 'Enter') {
      // Без стрілок Enter додає перший збіг, але лише якщо щось введено.
      const choice = active ?? (normalize(query) ? options[0] : undefined);
      if (choice) add(choice);
    } else if (event.key === 'Escape') {
      if (isOpen) close();
      else setQuery('');
    } else if (event.key === 'Backspace' && !query) {
      const last = selected.at(-1);
      if (last) remove(last.key);
    }
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        Пошук технологій
      </label>
      <div className="flex flex-wrap items-start gap-2">
        <div className="relative min-w-0 flex-1 basis-60">
          <div
            onClick={() => input.current?.focus()}
            className="flex min-h-11 cursor-text flex-wrap items-center gap-1.5 rounded-control border border-control bg-surface py-1 pr-2 pl-3 focus-within:border-primary focus-within:outline-1 focus-within:outline-primary"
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
              ref={input}
              id={id}
              role="combobox"
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded={isOpen}
              aria-controls={`${id}-list`}
              aria-activedescendant={active && optionId(active.key)}
              aria-describedby={`${id}-hint`}
              value={query}
              placeholder={selected.length === 0 ? 'Наприклад, React' : 'Додати ще'}
              onChange={(event) => {
                setQuery(event.target.value);
                setIsOpen(true);
                setActiveIndex(-1);
              }}
              onClick={() => setIsOpen(true)}
              onBlur={close}
              onKeyDown={onKeyDown}
              className="min-h-8 min-w-28 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm"
            />
          </div>
          <div
            hidden={!isOpen}
            // Натискання в переліку не має забирати фокус із поля.
            onMouseDown={(event) => event.preventDefault()}
            className="absolute inset-x-0 top-full z-[5] mt-1 max-h-72 overflow-y-auto rounded-control border border-line bg-surface p-1"
          >
            <ul id={`${id}-list`} role="listbox" aria-label="Технології">
              {options.map((skill) => (
                <li
                  key={skill.key}
                  id={optionId(skill.key)}
                  role="option"
                  aria-selected={skill === active}
                  onClick={() => add(skill)}
                  className="flex min-h-11 cursor-pointer items-center rounded-control px-3 text-sm font-medium hover:bg-tint aria-selected:bg-tint aria-selected:text-primary"
                >
                  {skill.name}
                </li>
              ))}
            </ul>
            <p role="status" className={options.length === 0 ? 'px-3 py-2.5 text-sm text-muted' : ''}>
              {isOpen &&
                options.length === 0 &&
                (query ? 'Такої технології у вибірці немає' : 'Усі технології вже вибрано')}
            </p>
          </div>
        </div>
        {selected.length > 0 && (
          <Button
            variant="quiet"
            onClick={() => {
              onChange([]);
              input.current?.focus();
            }}
          >
            Очистити
          </Button>
        )}
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
        Виберіть одну або кілька технологій, щоб побачити, як часто їх згадують разом.
      </p>
    </div>
  );
}

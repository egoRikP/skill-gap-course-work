import { useRef, type KeyboardEvent } from 'react';

interface TabsProps<Key extends string> {
  /** Префікс id: вкладки — `${id}-${key}`, вміст — `${id}-panel`. */
  id: string;
  label: string;
  /** count — скільки записів у вкладці. */
  tabs: readonly { key: Key; label: string; count?: number }[];
  value: Key;
  onChange: (key: Key) => void;
  /** Лінія — розділи сторінки, капсула — перемикач усередині розділу. */
  variant: 'line' | 'pill';
}

const LIST = {
  line: 'grid auto-cols-fr grid-flow-col',
  pill: '-ml-1 flex flex-wrap gap-1',
};
const TAB = {
  line: 'border-b-2 border-line px-2 aria-selected:border-primary sm:text-base',
  pill: 'rounded-full px-2.5 sm:px-4 aria-selected:bg-tint',
};

/** Вкладки за WAI-ARIA: стрілки перемикають, Tab переходить до вмісту. */
export function Tabs<Key extends string>({
  id,
  label,
  tabs,
  value,
  onChange,
  variant,
}: TabsProps<Key>) {
  const list = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = (tabs.findIndex(({ key }) => key === value) + step + tabs.length) % tabs.length;
    onChange(tabs[index]!.key);
    list.current?.querySelectorAll('button')[index]?.focus();
  };

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={LIST[variant]}
    >
      {tabs.map(({ key, label: text, count }) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`${id}-${key}`}
          aria-selected={value === key}
          aria-controls={`${id}-panel`}
          tabIndex={value === key ? 0 : -1}
          onClick={() => onChange(key)}
          className={`min-h-11 text-sm font-semibold text-muted hover:text-primary aria-selected:text-primary ${TAB[variant]}`}
        >
          {text}
          {count !== undefined && (
            <>
              {' '}
              <span className="ml-1 rounded-full bg-track px-2 py-0.5 text-xs text-muted-strong tabular-nums">
                {count}
              </span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}

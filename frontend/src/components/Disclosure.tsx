import { useId, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

interface DisclosureProps {
  title: string;
  isInitiallyOpen?: boolean;
  className?: string;
  children: ReactNode;
}

/** Згорнутий розділ із заголовком; у друкованому звіті відкритий завжди. */
export function Disclosure({
  title,
  isInitiallyOpen = false,
  className = '',
  children,
}: DisclosureProps) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  const id = useId();
  return (
    <div className={className}>
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => setIsOpen(!isOpen)}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-5 py-2.5 text-left font-semibold -outline-offset-3 hover:text-primary sm:px-6"
        >
          {title}
          <Icon name="down" className={`size-5 print:hidden ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={id} className={isOpen ? '' : 'hidden print:block'}>
        {children}
      </div>
    </div>
  );
}

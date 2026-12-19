import type { ComponentProps } from 'react';

export function Panel({ className = '', ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={`min-w-0 rounded-panel border border-line bg-surface ${className}`}
      {...props}
    />
  );
}

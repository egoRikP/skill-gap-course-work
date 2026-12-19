import type { ComponentProps } from 'react';
import { Link } from 'react-router';

type Variant = 'primary' | 'secondary' | 'quiet';

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-60';

const VARIANTS: Record<Variant, string> = {
  primary:
    'border-primary bg-primary text-white hover:border-primary-hover hover:bg-primary-hover',
  secondary: 'border-line bg-surface hover:border-primary hover:text-primary',
  quiet: 'border-transparent hover:bg-tint hover:text-primary',
};

interface StyleProps {
  variant?: Variant;
  className?: string;
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'> & StyleProps) {
  return <button type={type} className={`${BASE} ${VARIANTS[variant]} ${className}`} {...props} />;
}

export function ButtonLink({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={`${BASE} ${VARIANTS[variant]} ${className}`} {...props} />;
}

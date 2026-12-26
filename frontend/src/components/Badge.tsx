import type { ReactNode } from 'react';

const TONES = {
  accent: 'border-gap bg-tint text-primary',
  success: 'border-success-line bg-success-tint text-success',
  neutral: 'border-line text-muted',
  /** Ще невідомо або не завершено. */
  pending: 'border-dashed border-control text-muted',
  warning: 'border-warning-line bg-warning-tint text-warning',
  danger: 'border-danger-line bg-danger-tint text-danger',
};

export type BadgeTone = keyof typeof TONES;

/** Короткий стан або тип запису; зміст передає текст, а не лише колір. */
export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface StateBoxProps {
  icon: IconName;
  title: string;
  message: string;
  /** Дія, яка виводить зі стану: повтор, повернення тощо. */
  action?: ReactNode;
  role?: 'alert';
  /** h2 — якщо стан показано всередині сторінки з власним заголовком. */
  heading?: 'h1' | 'h2';
}

/** Стан сторінки або панелі, у якому немає даних: помилка, порожньо, не знайдено. */
export function StateBox({
  icon,
  title,
  message,
  action,
  role,
  heading: Heading = 'h1',
}: StateBoxProps) {
  return (
    <div role={role} className="grid justify-items-center gap-2 px-5 py-11 text-center">
      <span className="mb-1 grid size-11 place-items-center rounded-xl bg-tint text-primary">
        <Icon name={icon} className="size-6" />
      </span>
      <Heading className="text-lg font-semibold tracking-tight">{title}</Heading>
      <p className="max-w-md text-sm text-muted">{message}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Завантаження…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 px-5 py-16 text-muted">
      <span className="size-5 animate-spin rounded-full border-2 border-gap border-t-primary" />
      {label}
    </div>
  );
}

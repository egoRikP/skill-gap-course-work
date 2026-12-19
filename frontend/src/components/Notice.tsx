import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function WarningNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-control border border-warning-line bg-warning-tint px-3.5 py-3 text-sm text-warning">
      <Icon name="alert" className="mt-0.5 size-4.5" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Повідомлення про помилку; скринрідер озвучує його одразу після появи. */
export function ErrorNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-control border border-danger-line bg-danger-tint px-3.5 py-3 text-sm text-danger"
    >
      <Icon name="alert" className="mt-0.5 size-4.5" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

import type { ReactNode } from 'react';
import { WarningNotice } from '../components/Notice';

/** Наслідки зміни цілі; однакові всюди, де її можна змінити. */
export function GoalChangeWarning({ children }: { children?: ReactNode }) {
  return (
    <WarningNotice>
      {children}
      Поточна дорожня карта стане недоступною, для нової цілі її потрібно буде сформувати знову.
      Підтверджені рівні збережуться.
    </WarningNotice>
  );
}

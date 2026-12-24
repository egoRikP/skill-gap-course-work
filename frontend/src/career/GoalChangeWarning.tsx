import type { ReactNode } from 'react';
import { WarningNotice } from '../components/Notice';

/** Наслідки зміни цілі; однакові всюди, де її можна змінити. */
export function GoalChangeWarning({ children }: { children?: ReactNode }) {
  return (
    <WarningNotice>
      {children}
      Поточна ціль перейде до попередніх, і до неї можна буде повернутися. Дорожню карту потрібно
      буде сформувати знову. Підтверджені рівні збережуться.
    </WarningNotice>
  );
}

import type { ReactNode } from 'react';
import { AttemptError } from '../diagnostics/AttemptError';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { useOpenDiagnostics } from '../diagnostics/useOpenDiagnostics';

/** Запуск повної перевірки теми; спільний для всієї сторінки. */
export interface TopicCheck {
  start: (topicKey: string) => void;
  isPending: boolean;
  /** Є незавершена перевірка: іншу сервер почати не дасть. */
  isLocked: boolean;
  /** Помилка запуску саме цієї теми. */
  noticeFor: (topicKey: string) => ReactNode;
}

export function useTopicCheck(isLocked: boolean): TopicCheck {
  const openDiagnostics = useOpenDiagnostics();
  const action = useAttemptAction(openDiagnostics);
  return {
    start: (topic) => void action.run('', { topic }, openDiagnostics),
    isPending: action.isPending,
    isLocked,
    noticeFor: (key) =>
      action.error?.topic === key && <AttemptError action={action} className="col-span-full" />,
  };
}

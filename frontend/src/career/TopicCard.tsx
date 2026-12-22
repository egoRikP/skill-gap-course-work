import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Badge } from '../components/Badge';
import { Icon } from '../components/Icon';
import { LevelScale } from '../components/LevelScale';
import { PrintedPriority } from './PriorityDetails';

/** Запуск перевірки знань теми; спільний для всієї сторінки. */
export interface StartCheck {
  start: (topicKey: string) => void;
  isPending: boolean;
  /** Є незавершена перевірка: іншу сервер почати не дасть. */
  isLocked: boolean;
  /** Помилка запуску саме цієї теми. */
  noticeFor: (topicKey: string) => ReactNode;
}

export interface TopicCardProps {
  topic: { key: string; name: string; skill: string };
  confirmedLevel: number | null;
  requiredLevel: number;
  priority: number;
  /** learn — матеріали відкрито; check — потрібна перевірка знань. */
  action: 'learn' | 'check';
  /** Теми, які варто пройти раніше; це порада, а не обмеження. */
  prerequisites?: string[];
  /** Одна з тем, після яких можна сформувати дорожню карту. */
  isInitial?: boolean;
  /** Згорнута частина карти; у друкованому звіті видно завжди. */
  isCollapsed?: boolean;
  check: StartCheck;
}

// Посилання чи кнопка накриває всю картку, тож фокус показуємо навколо неї.
const ACTION =
  'inline-flex items-center gap-2 text-left text-sm font-semibold text-primary after:absolute after:inset-0 after:rounded-panel focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-primary disabled:opacity-60';

/** Картка теми: стан, рівні та одна наступна дія. Натиснути можна будь-де. */
export function TopicCard({
  topic,
  confirmedLevel,
  requiredLevel,
  priority,
  action,
  prerequisites = [],
  isInitial = false,
  isCollapsed = false,
  check,
}: TopicCardProps) {
  const isLocked = action === 'check' && check.isLocked;
  const notice = check.noticeFor(topic.key);
  const label = confirmedLevel === null ? 'Перевірити знання' : 'Перевірити знання знову';
  const arrow = (
    <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
  );
  return (
    <li
      className={`group relative ${isCollapsed ? 'hidden print:flex' : 'flex'} min-w-0 break-inside-avoid flex-col gap-3 rounded-panel border border-line bg-surface p-4 ${
        isLocked ? '' : 'transition-colors hover:border-primary'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-control ${
            action === 'learn' ? 'bg-tint text-primary' : 'bg-track text-muted-strong'
          }`}
        >
          <Icon name={action === 'learn' ? 'files' : 'checklist'} />
        </span>
        {confirmedLevel === null ? (
          <Badge tone="pending">Не оцінено</Badge>
        ) : (
          <Badge tone="warning">Є прогалина</Badge>
        )}
      </div>
      <div>
        <h3 className="text-base leading-snug font-semibold break-words">{topic.name}</h3>
        <p className="text-sm text-muted">
          {topic.skill}
          {isInitial && ' · початкова тема'}
        </p>
      </div>
      <LevelScale current={confirmedLevel} required={requiredLevel} hasStatus />
      {prerequisites.length > 0 && (
        <p className="text-sm break-words text-muted">Бажано спершу: {prerequisites.join(', ')}</p>
      )}
      <PrintedPriority priority={priority} />
      <div className="mt-auto border-t border-line pt-3 print:hidden">
        {action === 'learn' ? (
          <Link
            to={`/goal/topics/${topic.key}`}
            aria-label={`Вивчити тему: ${topic.name}`}
            className={ACTION}
          >
            Вивчити тему {arrow}
          </Link>
        ) : isLocked ? (
          <p className="text-sm text-muted">Спершу завершіть розпочату перевірку</p>
        ) : (
          <button
            type="button"
            aria-label={`${label}: ${topic.name}`}
            disabled={check.isPending}
            onClick={() => check.start(topic.key)}
            className={ACTION}
          >
            {label} {arrow}
          </button>
        )}
      </div>
      {notice && <div className="relative z-1">{notice}</div>}
    </li>
  );
}

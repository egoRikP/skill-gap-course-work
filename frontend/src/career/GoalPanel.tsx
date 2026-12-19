import type { ReactNode } from 'react';
import { Panel } from '../components/Panel';
import { formatDate } from '../format';
import { LEVEL_NAMES, type Level } from '../market/types';

interface GoalPanelProps {
  goal: { profession: { name: string }; level: Level };
  /** Кнопки; у друкованому звіті їх замінює дата. */
  children: ReactNode;
}

/** Шапка персонального звіту: ціль і дії з ним. */
export function GoalPanel({ goal, children }: GoalPanelProps) {
  return (
    <Panel
      aria-labelledby="goal-title"
      className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div>
        <p className="text-sm text-muted">Ціль</p>
        <h2 id="goal-title" className="mt-0.5 text-xl font-bold tracking-tight sm:text-[23px]">
          {goal.profession.name} · {LEVEL_NAMES[goal.level]}
        </h2>
        <p className="mt-1 hidden text-sm text-muted print:block">
          Звіт сформовано {formatDate(new Date())}
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5 print:hidden">{children}</div>
    </Panel>
  );
}

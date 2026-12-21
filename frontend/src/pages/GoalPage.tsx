import { useEffect, useRef, useState } from 'react';
import { GoalForm } from '../career/GoalForm';
import { NextStep } from '../career/NextStep';
import type { CareerGoal } from '../career/types';
import { Button } from '../components/Button';
import { NARROW_WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState } from '../components/StateBox';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';

export function GoalPage() {
  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <title>Огляд розвитку — Skill-Gap</title>
      <PageHeading
        title="Огляд розвитку"
        intro="Професія та рівень, до яких ви готуєтеся. Одночасно може бути одна ціль."
      />
      <GoalLoader />
    </div>
  );
}

function GoalLoader() {
  const state = useApi<{ goal: CareerGoal | null }>('/career/goal');

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return (
      <Panel>
        <LoadError title="Не вдалося завантажити ціль" retry={state.retry} />
      </Panel>
    );
  }
  return <Goal initial={state.data.goal} />;
}

function Goal({ initial }: { initial: CareerGoal | null }) {
  const [goal, setGoal] = useState(initial);
  const [isEditing, setIsEditing] = useState(initial === null);
  const summary = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);

  // Форма зникає разом із кнопкою, тому фокус переводимо на результат,
  // а сторінку прокручуємо до початку: там «Наступний крок».
  useEffect(() => {
    if (!isFirstRender.current && !isEditing) {
      summary.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
    isFirstRender.current = false;
  }, [isEditing]);

  if (isEditing || !goal) {
    return (
      <Panel>
        <GoalForm
          current={goal}
          onCancel={() => setIsEditing(false)}
          onSaved={(saved) => {
            setGoal(saved);
            setIsEditing(false);
          }}
        />
      </Panel>
    );
  }

  return (
    <div className="grid gap-4">
      <NextStep />
      <Panel
        aria-labelledby="goal-title"
        className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div>
          <p className="text-sm text-muted">Поточна ціль</p>
          <h2
            id="goal-title"
            ref={summary}
            tabIndex={-1}
            className="mt-0.5 text-xl font-bold tracking-tight outline-none sm:text-[23px]"
          >
            {goal.profession.name} · {LEVEL_NAMES[goal.level]}
          </h2>
        </div>
        <Button
          variant="secondary"
          className="self-start sm:self-auto"
          onClick={() => setIsEditing(true)}
        >
          Змінити ціль
        </Button>
      </Panel>
    </div>
  );
}

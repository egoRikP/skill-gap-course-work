import { useEffect, useRef, useState } from 'react';
import { GoalForm } from '../career/GoalForm';
import { Development } from '../career/Development';
import type { CareerGoal } from '../career/types';
import { WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState } from '../components/StateBox';
import { useApi } from '../useApi';

export function GoalPage() {
  return (
    <div className={`${WRAP} py-7 sm:py-10 print:py-0`}>
      <title>Мій розвиток — Skill-Gap</title>
      <PageHeading title="Мій розвиток" />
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
  // а сторінку прокручуємо до початку: там нова ціль.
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
    <Development goal={goal} headingRef={summary} onChangeGoal={() => setIsEditing(true)} />
  );
}

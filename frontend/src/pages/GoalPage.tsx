import { useEffect, useRef, useState } from 'react';
import { GoalForm } from '../career/GoalForm';
import type { CareerGoal, InitialTopic } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadingState, StateBox } from '../components/StateBox';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';

export function GoalPage() {
  return (
    <div className={`${WRAP} py-7 sm:py-10`}>
      <title>Моя ціль — Skill-Gap</title>
      <PageHeading
        title="Моя ціль"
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
        <StateBox
          role="alert"
          heading="h2"
          icon="alert"
          title="Не вдалося завантажити ціль"
          message="Перевірте підключення та повторіть спробу."
          action={
            <Button variant="secondary" onClick={state.retry}>
              Спробувати ще раз
            </Button>
          }
        />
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

  // Форма зникає разом із кнопкою, тому фокус переводимо на результат.
  useEffect(() => {
    if (!isFirstRender.current && !isEditing) summary.current?.focus();
    isFirstRender.current = false;
  }, [isEditing]);

  if (isEditing || !goal) {
    return (
      <Panel className="max-w-3xl">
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
    <div className="grid max-w-3xl gap-4">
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
        <Button variant="secondary" onClick={() => setIsEditing(true)}>
          Змінити ціль
        </Button>
      </Panel>

      <Panel aria-labelledby="topics-title" className="overflow-hidden">
        <div className="px-5 py-4 sm:px-6 sm:py-5">
          <h2 id="topics-title" className="text-xl font-bold tracking-tight">
            Початкова діагностика
          </h2>
          <p className="mt-1 text-sm text-muted">
            З цих тем варто почати. Порядок визначає вага навички в професії.
          </p>
        </div>
        <ol className="divide-y divide-line border-t border-line">
          {goal.initialTopics.map((topic, index) => (
            <TopicRow key={topic.key} topic={topic} position={index + 1} />
          ))}
        </ol>
        <div className="flex flex-wrap gap-2.5 border-t border-line px-5 py-4 sm:px-6">
          <ButtonLink to="/goal/diagnostics">Перейти до діагностики</ButtonLink>
          <ButtonLink to="/goal/skill-gap" variant="secondary">
            Мій Skill-Gap
          </ButtonLink>
          <ButtonLink to="/goal/roadmap" variant="secondary">
            Моя Roadmap
          </ButtonLink>
        </div>
      </Panel>
    </div>
  );
}

function TopicRow({ topic, position }: { topic: InitialTopic; position: number }) {
  const isAssessed = topic.confirmedLevel !== null;
  return (
    <li className="flex items-start gap-3 px-5 py-3.5 sm:items-center sm:px-6">
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint text-sm font-semibold text-primary"
      >
        {position}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="font-semibold break-words">{topic.name}</p>
          <p className="text-sm text-muted">
            {topic.skill} · потрібен рівень {topic.requiredLevel} з 5
          </p>
        </div>
        <span
          className={`self-start rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap sm:self-auto ${
            isAssessed
              ? 'border-gap bg-tint text-primary'
              : 'border-dashed border-control text-muted'
          }`}
        >
          {isAssessed ? `Оцінено: рівень ${topic.confirmedLevel}` : 'Не оцінено'}
        </span>
      </div>
    </li>
  );
}

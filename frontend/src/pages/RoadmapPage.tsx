import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, send } from '../api';
import { GoalPanel } from '../career/GoalPanel';
import { NoGoalState } from '../career/NoGoalState';
import { PrintedPriority, PriorityDetails } from '../career/PriorityDetails';
import type { Roadmap, RoadmapStep } from '../career/types';
import { Badge } from '../components/Badge';
import { Button, ButtonLink } from '../components/Button';
import { NARROW_WRAP } from '../components/Layout';
import { LevelScale } from '../components/LevelScale';
import { ErrorNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { AttemptError } from '../diagnostics/AttemptError';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { formatDate } from '../format';
import { useApi } from '../useApi';

export function RoadmapPage() {
  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10 print:py-0`}>
      <title>Моя Roadmap — Skill-Gap</title>
      <PageHeading
        title="Моя Roadmap"
        intro="Що діагностувати й вивчати далі, щоб досягти вашої цілі."
      />
      <Loader />
    </div>
  );
}

function Loader() {
  const state = useApi<{ roadmap: Roadmap | null }>('/career/roadmap');

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return (
      <Panel>
        <LoadError title="Не вдалося завантажити Roadmap" retry={state.retry} />
      </Panel>
    );
  }
  const { roadmap } = state.data;
  if (!roadmap) return <NoGoalState message="Кроки Roadmap залежать від професії та рівня." />;
  return <RoadmapView initial={roadmap} />;
}

function RoadmapView({ initial }: { initial: Roadmap }) {
  const [roadmap, setRoadmap] = useState(initial);
  const isGenerated = roadmap.status !== 'NOT_GENERATED';
  const plan = useRef<HTMLElement>(null);
  const isFirstRender = useRef(true);

  // Сформований план замінює кнопку, тому фокус переводимо на нього.
  useEffect(() => {
    if (!isFirstRender.current && isGenerated) plan.current?.focus({ preventScroll: true });
    isFirstRender.current = false;
  }, [isGenerated]);

  return (
    <div className="grid gap-4">
      <GoalPanel goal={roadmap}>
        {isGenerated && (
          <Button variant="secondary" onClick={() => window.print()}>
            Друк
          </Button>
        )}
      </GoalPanel>

      {!isGenerated && <NotGenerated roadmap={roadmap} onGenerated={setRoadmap} />}
      {isGenerated && (
        <section ref={plan} tabIndex={-1} aria-label="Кроки Roadmap" className="grid gap-4 outline-none">
          {roadmap.status === 'COMPLETED' && (
            <Panel>
              <StateBox
                heading="h2"
                icon="checklist"
                title="Усі вимоги виконано"
                message="Діагностика підтвердила потрібний рівень з усіх тем вашої цілі."
              />
            </Panel>
          )}
          <Steps steps={roadmap.steps} />
        </section>
      )}
    </div>
  );
}

function NotGenerated({
  roadmap,
  onGenerated,
}: {
  roadmap: Roadmap;
  onGenerated: (roadmap: Roadmap) => void;
}) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setError(null);
    setIsPending(true);
    try {
      onGenerated((await send<{ roadmap: Roadmap }>('POST', '/career/roadmap')).roadmap);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося сформувати Roadmap.');
      setIsPending(false);
    }
  };

  if (!roadmap.canGenerate) {
    return (
      <Panel>
        <StateBox
          heading="h2"
          icon="route"
          title="Спершу оцініть хоча б одну тему"
          message="Roadmap спирається на підтверджені рівні, тому потрібна початкова діагностика."
          action={<ButtonLink to="/goal/diagnostics">До діагностики</ButtonLink>}
        />
      </Panel>
    );
  }
  return (
    <>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <Panel>
        <StateBox
          heading="h2"
          icon="route"
          title="Roadmap ще не сформовано"
          message="Результатів діагностики вже достатньо. Неоцінені теми увійдуть до неї як діагностика."
          action={
            <Button disabled={isPending} onClick={() => void generate()}>
              {isPending ? 'Формуємо…' : 'Сформувати Roadmap'}
            </Button>
          }
        />
      </Panel>
    </>
  );
}

function Steps({ steps }: { steps: RoadmapStep[] }) {
  const navigate = useNavigate();
  // Сторінка діагностики сама відкриє активну спробу, зокрема розпочату раніше.
  const openDiagnostics = () => void navigate('/goal/diagnostics');
  const action = useAttemptAction(openDiagnostics);
  const { run, isPending, error } = action;
  const pending = steps.filter(({ status }) => status === 'PENDING');
  const [first, ...rest] = pending;
  const completed = steps.filter(({ status }) => status === 'COMPLETED');

  const errorFor = ({ topic }: RoadmapStep) =>
    error?.topic === topic.key && <AttemptError action={action} className="sm:col-span-full" />;
  const diagnose = (
    { topic, type, status }: RoadmapStep,
    variant: 'primary' | 'secondary' | 'quiet',
  ) => (
    <Button
      variant={variant}
      aria-label={`${type === 'DIAGNOSTIC' && status === 'PENDING' ? 'Пройти діагностику' : 'Повторити діагностику'}: ${topic.name}`}
      disabled={isPending}
      onClick={() => void run('', { topic: topic.key }, openDiagnostics)}
    >
      {type === 'DIAGNOSTIC' && status === 'PENDING' ? 'Пройти діагностику' : 'Повторити діагностику'}
    </Button>
  );
  const learn = ({ topic, status }: RoadmapStep, variant: 'primary' | 'secondary') => {
    const label = status === 'COMPLETED' ? 'Матеріали' : 'Вивчати';
    return (
      <ButtonLink
        to={`/goal/topics/${topic.key}`}
        variant={variant}
        aria-label={`${label}: ${topic.name}`}
      >
        {label}
      </ButtonLink>
    );
  };

  return (
    <>
      {first && (
        <FirstStep step={first} notice={errorFor(first)}>
          {first.type === 'LEARNING' && learn(first, 'primary')}
          {diagnose(first, first.type === 'LEARNING' ? 'secondary' : 'primary')}
        </FirstStep>
      )}
      {rest.length > 0 && (
        <StepGroup title="Наступні кроки" count={rest.length}>
          <ol start={2} className="divide-y divide-line border-t border-line">
            {rest.map((step) => (
              <StepRow key={step.topic.key} step={step} notice={errorFor(step)}>
                {step.type === 'LEARNING' && learn(step, 'secondary')}
                {diagnose(step, step.type === 'LEARNING' ? 'quiet' : 'secondary')}
              </StepRow>
            ))}
          </ol>
          <PriorityDetails topics={pending.map(({ topic, priority }) => ({ ...topic, priority }))}>
            Пріоритет кроку враховує й важливіші теми, які від нього залежать.
          </PriorityDetails>
        </StepGroup>
      )}
      {completed.length > 0 && (
        <StepGroup title="Завершені" count={completed.length}>
          <ul className="divide-y divide-line border-t border-line">
            {completed.map((step) => (
              <StepRow key={step.topic.key} step={step} notice={errorFor(step)}>
                {learn(step, 'secondary')}
                {diagnose(step, 'quiet')}
              </StepRow>
            ))}
          </ul>
        </StepGroup>
      )}
    </>
  );
}

function StepGroup({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <Panel className="overflow-hidden">
      <h2 className="break-after-avoid px-5 py-4 text-lg font-bold tracking-tight sm:px-6">
        {title} <span className="font-normal text-muted">({count})</span>
      </h2>
      {children}
    </Panel>
  );
}

interface StepProps {
  step: RoadmapStep;
  notice: ReactNode;
  /** Дії з темою. */
  children: ReactNode;
}

function StepType({ type }: Pick<RoadmapStep, 'type'>) {
  return (
    <Badge tone={type === 'LEARNING' ? 'accent' : 'pending'}>
      {type === 'LEARNING' ? 'Навчання' : 'Діагностика'}
    </Badge>
  );
}

/** Крок, з якого варто почати: виділений, зі шкалою та головною дією. */
function FirstStep({ step, notice, children }: StepProps) {
  const { topic, type, targetLevel, confirmedLevel, prerequisites, priority } = step;
  return (
    <Panel
      aria-labelledby="first-step-title"
      className="grid break-inside-avoid gap-4 border-primary p-5 sm:p-6"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-primary">Наступний крок</p>
          <StepType type={type} />
        </div>
        <h2
          id="first-step-title"
          className="mt-1 text-xl font-bold tracking-tight break-words sm:text-[23px]"
        >
          {topic.name}
        </h2>
        <p className="text-sm text-muted">
          {topic.skill}
          {confirmedLevel === null && ` · потрібен рівень ${targetLevel}`}
        </p>
        {prerequisites.length > 0 && (
          <p className="mt-1 text-sm text-muted">Спершу: {prerequisites.join(', ')}</p>
        )}
        <PrintedPriority priority={priority} />
      </div>
      <div className="sm:max-w-72">
        <LevelScale current={confirmedLevel} required={targetLevel} />
      </div>
      <p className="text-sm text-muted">
        {type === 'LEARNING'
          ? 'Опрацюйте матеріали й практику. Крок завершить повторна діагностика.'
          : 'Після діагностики Roadmap оновиться за її результатом.'}
      </p>
      <div className="flex flex-wrap gap-2.5 print:hidden">{children}</div>
      {notice}
    </Panel>
  );
}

function StepRow({ step, notice, children }: StepProps) {
  const { topic, type, status, targetLevel, confirmedLevel, prerequisites, position } = step;
  return (
    <li className="grid break-inside-avoid gap-x-5 gap-y-2 px-5 py-3 sm:grid-cols-[1fr_auto] sm:items-center sm:px-6">
      <div className="flex min-w-0 items-start gap-3">
        {position !== null && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint text-sm font-semibold text-primary">
            {position}
          </span>
        )}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 font-semibold break-words">{topic.name}</span>
            {status === 'PENDING' && <StepType type={type} />}
          </p>
          <p className="text-sm text-muted">
            {topic.skill} · {confirmedLevel === null ? 'Не оцінено' : `Рівень ${confirmedLevel}`} /
            потрібен {targetLevel}
          </p>
          {prerequisites.length > 0 && (
            <p className="text-sm text-muted">Спершу: {prerequisites.join(', ')}</p>
          )}
          {step.completedAt && (
            <p className="text-sm text-muted">Завершено {formatDate(new Date(step.completedAt))}</p>
          )}
          {status === 'PENDING' && <PrintedPriority priority={step.priority} />}
        </div>
      </div>
      <div
        className={`flex flex-wrap gap-2 print:hidden ${position === null ? '' : 'pl-11 sm:pl-0'}`}
      >
        {children}
      </div>
      {notice}
    </li>
  );
}

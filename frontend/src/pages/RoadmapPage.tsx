import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, send } from '../api';
import { GoalPanel } from '../career/GoalPanel';
import { NoGoalState } from '../career/NoGoalState';
import type { Roadmap, RoadmapStep } from '../career/types';
import { Badge } from '../components/Badge';
import { Button, ButtonLink } from '../components/Button';
import { WRAP } from '../components/Layout';
import { LevelScale } from '../components/LevelScale';
import { ErrorNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { AttemptError } from '../diagnostics/AttemptError';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { formatDate, formatPriority } from '../format';
import { useApi } from '../useApi';

export function RoadmapPage() {
  return (
    <div className={`${WRAP} py-7 sm:py-10 print:py-0`}>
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
      <Panel className="max-w-3xl">
        <LoadError title="Не вдалося завантажити Roadmap" retry={state.retry} />
      </Panel>
    );
  }
  const { roadmap } = state.data;
  if (!roadmap) return <NoGoalState message="Кроки плану залежать від професії та рівня." />;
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
    <div className="grid max-w-3xl gap-4">
      <GoalPanel goal={roadmap}>
        <ButtonLink to="/goal/skill-gap" variant="secondary">
          Мій Skill-Gap
        </ButtonLink>
        {isGenerated && (
          <Button variant="secondary" onClick={() => window.print()}>
            Друк
          </Button>
        )}
      </GoalPanel>

      {!isGenerated && <NotGenerated roadmap={roadmap} onGenerated={setRoadmap} />}
      {isGenerated && (
        <section ref={plan} tabIndex={-1} aria-label="План" className="grid gap-4 outline-none">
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
          message="План спирається на підтверджені рівні, тому потрібна початкова діагностика."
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
          message="Результатів діагностики вже достатньо. Неоцінені теми увійдуть до плану як діагностика."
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
  const completed = steps.filter(({ status }) => status === 'COMPLETED');

  const errorFor = ({ topic }: RoadmapStep) =>
    error?.topic === topic.key && <AttemptError action={action} className="sm:col-span-full" />;
  const diagnose = ({ topic, type, status }: RoadmapStep, isNext = false) => {
    const isFirstTime = type === 'DIAGNOSTIC' && status === 'PENDING';
    return (
      <Button
        variant={isNext && isFirstTime ? 'primary' : 'secondary'}
        className="mt-2 w-full print:hidden"
        aria-label={`${isFirstTime ? 'Почати діагностику' : 'Перевірити знову'}: ${topic.name}`}
        disabled={isPending}
        onClick={() => void run('', { topic: topic.key }, openDiagnostics)}
      >
        {isFirstTime ? 'Почати' : 'Перевірити знову'}
      </Button>
    );
  };

  return (
    <>
      {pending.length > 0 && (
        <StepGroup
          title="Наступні кроки"
          count={pending.length}
          note="Рекомендований порядок. Пріоритет кроку враховує й важливіші теми, які від нього залежать. Навчальний крок завершує повторна діагностика."
        >
          <ol className="divide-y divide-line border-t border-line">
            {pending.map((step, index) => (
              <StepRow key={step.topic.key} step={step} notice={errorFor(step)}>
                <p className="text-muted">Пріоритет {formatPriority(step.priority)}</p>
                {step.type === 'LEARNING' && (
                  <ButtonLink
                    to={`/goal/topics/${step.topic.key}`}
                    variant={index === 0 ? 'primary' : 'secondary'}
                    className="mt-2 w-full print:hidden"
                    aria-label={`Вивчати: ${step.topic.name}`}
                  >
                    Вивчати
                  </ButtonLink>
                )}
                {diagnose(step, index === 0)}
              </StepRow>
            ))}
          </ol>
        </StepGroup>
      )}
      {completed.length > 0 && (
        <StepGroup title="Завершені" count={completed.length}>
          <ul className="divide-y divide-line border-t border-line">
            {completed.map((step) => (
              <StepRow key={step.topic.key} step={step} notice={errorFor(step)}>
                <p className="font-semibold">Завершено</p>
                {step.completedAt && (
                  <p className="text-muted">{formatDate(new Date(step.completedAt))}</p>
                )}
                <ButtonLink
                  to={`/goal/topics/${step.topic.key}`}
                  variant="secondary"
                  className="mt-2 w-full print:hidden"
                  aria-label={`Матеріали: ${step.topic.name}`}
                >
                  Матеріали
                </ButtonLink>
                {diagnose(step)}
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
  note,
  children,
}: {
  title: string;
  count: number;
  note?: string;
  children: ReactNode;
}) {
  return (
    <Panel className="overflow-hidden">
      <div className="break-after-avoid px-5 py-4 sm:px-6">
        <h2 className="text-lg font-bold tracking-tight">
          {title} <span className="font-normal text-muted">({count})</span>
        </h2>
        {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      </div>
      {children}
    </Panel>
  );
}

interface StepRowProps {
  step: RoadmapStep;
  notice: ReactNode;
  children: ReactNode;
}

function StepRow({ step, notice, children }: StepRowProps) {
  const { topic, type, targetLevel, confirmedLevel, prerequisites, position } = step;
  return (
    <li className="grid break-inside-avoid gap-3 px-5 py-4 sm:grid-cols-[1fr_180px_160px] sm:items-center sm:gap-5 sm:px-6">
      <div className="flex min-w-0 items-start gap-3">
        {position !== null && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint text-sm font-semibold text-primary">
            {position}
          </span>
        )}
        <div className="min-w-0">
          <p className="font-semibold break-words">{topic.name}</p>
          <p className="text-sm text-muted">
            {topic.skill}
            {confirmedLevel === null && ` · потрібен рівень ${targetLevel}`}
          </p>
          <p className="mt-1.5">
            <Badge tone={type === 'LEARNING' ? 'accent' : 'pending'}>
              {type === 'LEARNING' ? 'Навчання' : 'Діагностика'}
            </Badge>
          </p>
          {prerequisites.length > 0 && (
            <p className="mt-1.5 text-sm text-muted">Спершу: {prerequisites.join(', ')}</p>
          )}
        </div>
      </div>
      <LevelScale current={confirmedLevel} required={targetLevel} />
      <div className="text-sm">{children}</div>
      {notice}
    </li>
  );
}

import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button, ButtonLink } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState } from '../components/StateBox';
import { AttemptError } from '../diagnostics/AttemptError';
import type { Attempt } from '../diagnostics/types';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { formatCount } from '../format';
import { useDiagnosticsState, useOpenDiagnostics } from '../diagnostics/useOpenDiagnostics';
import { useApi } from '../useApi';
import { stepAction } from './step';
import type { Roadmap, RoadmapStep, SkillGap } from './types';
import { useGenerateRoadmap } from './useGenerateRoadmap';

/**
 * Одна головна дія за поточним станом цілі.
 * fallback замінює блок, якщо цілі немає або дані не завантажилися.
 */
export function NextStep({ fallback }: { fallback?: ReactNode }) {
  const [version, setVersion] = useState(0);
  return <Loader key={version} fallback={fallback} onRetry={() => setVersion(version + 1)} />;
}

function Loader({ fallback, onRetry }: { fallback: ReactNode; onRetry: () => void }) {
  const roadmap = useApi<{ roadmap: Roadmap | null }>('/career/roadmap');
  const active = useApi<{ attempt: Attempt | null }>('/diagnostics/attempts/active');
  const skillGap = useApi<{ skillGap: SkillGap | null }>('/career/skill-gap');

  if (roadmap.status === 'error' || active.status === 'error' || skillGap.status === 'error') {
    return (
      fallback ?? (
        <Panel>
          <LoadError title="Не вдалося визначити наступний крок" retry={onRetry} />
        </Panel>
      )
    );
  }
  if (
    roadmap.status === 'loading' ||
    active.status === 'loading' ||
    skillGap.status === 'loading'
  ) {
    return (
      <Panel>
        <LoadingState />
      </Panel>
    );
  }
  if (!roadmap.data.roadmap || !skillGap.data.skillGap) return fallback;

  const { topics } = skillGap.data.skillGap;
  const assessed = topics.filter(({ gap }) => gap !== null).length;
  const satisfied = topics.filter(({ gap }) => gap === 0).length;
  return (
    <Panel aria-labelledby="next-step-title" className="grid gap-4 p-5 sm:p-6">
      <Step roadmap={roadmap.data.roadmap} attempt={active.data.attempt} />
      <p className="border-t border-line pt-4 text-sm text-muted">
        Оцінено {assessed} з {formatCount(topics.length, ['теми', 'тем', 'тем'])} · вимоги виконано:{' '}
        {satisfied} з {topics.length}
      </p>
    </Panel>
  );
}

function Step({ roadmap, attempt }: { roadmap: Roadmap; attempt: Attempt | null }) {
  const diagnosticsState = useDiagnosticsState();
  if (attempt) {
    return (
      <StepText
        title={`Завершіть перевірку: ${attempt.topic.name}`}
        text="Надані відповіді збережено, можна продовжити з того самого питання."
      >
        <ButtonLink to="/goal/diagnostics" state={diagnosticsState}>
          Продовжити перевірку
        </ButtonLink>
      </StepText>
    );
  }
  if (roadmap.startCheck?.status === 'ACTIVE') {
    return (
      <StepText
        title="Завершіть стартову перевірку"
        text="Надані відповіді збережено, можна продовжити з того самого питання."
      >
        <ButtonLink to="/goal/start-check">Продовжити перевірку</ButtonLink>
      </StepText>
    );
  }
  if (roadmap.status === 'NOT_GENERATED') {
    return roadmap.canGenerate ? (
      <GenerateStep />
    ) : (
      <StepText
        title="Пройдіть стартову перевірку"
        text="До 14 питань з усіх тем цілі, і ми складемо дорожню карту."
      >
        <ButtonLink to="/goal/start-check">Почати</ButtonLink>
      </StepText>
    );
  }
  // Незавершені кроки сервер повертає першими, за порядком виконання.
  const step = roadmap.steps.find(({ status }) => status === 'PENDING');
  if (!step) {
    return (
      <StepText
        title="Усі вимоги виконано"
        text="Перевірки підтвердили потрібний рівень з усіх тем. За бажання змініть ціль."
      >
        <ButtonLink to="/goal">Переглянути результат</ButtonLink>
      </StepText>
    );
  }
  if (step.type === 'DIAGNOSTIC') return <DiagnosticStep step={step} />;
  return (
    <StepText
      title={`Вивчіть тему: ${step.topic.name}`}
      text={
        step.confirmedLevel === null
          ? 'Почніть з матеріалу, а після практики підтвердьте рівень.'
          : `Ваш рівень: ${step.confirmedLevel}, потрібен ${step.targetLevel}. Після навчання перевірте знання знову.`
      }
    >
      <ButtonLink to={`/goal/topics/${step.topic.key}`}>{stepAction(step)}</ButtonLink>
    </StepText>
  );
}

function DiagnosticStep({ step }: { step: RoadmapStep }) {
  const { topic, targetLevel } = step;
  const openDiagnostics = useOpenDiagnostics();
  const action = useAttemptAction(openDiagnostics);
  return (
    <StepText
      title={`Оцініть тему: ${topic.name}`}
      text={`Рівень ще не підтверджено, для цілі потрібен ${targetLevel}.`}
      notice={<AttemptError action={action} />}
    >
      <Button
        disabled={action.isPending}
        onClick={() => void action.run('', { topic: topic.key }, openDiagnostics)}
      >
        {stepAction(step)}
      </Button>
    </StepText>
  );
}

function GenerateStep() {
  const navigate = useNavigate();
  const { generate, isPending, error } = useGenerateRoadmap(() => void navigate('/goal'));

  return (
    <StepText
      title="Сформуйте дорожню карту"
      text="Даних уже достатньо. Неоцінені теми теж увійдуть до карти."
      notice={error && <ErrorNotice>{error}</ErrorNotice>}
    >
      <Button disabled={isPending} onClick={() => void generate()}>
        {isPending ? 'Формуємо…' : 'Сформувати дорожню карту'}
      </Button>
    </StepText>
  );
}

interface StepTextProps {
  title: string;
  text: string;
  notice?: ReactNode;
  /** Головна дія. */
  children: ReactNode;
}

function StepText({ title, text, notice, children }: StepTextProps) {
  return (
    <>
      <div>
        <p className="text-sm font-semibold text-primary">Наступний крок</p>
        <h2
          id="next-step-title"
          className="mt-0.5 text-xl font-bold tracking-tight break-words sm:text-[23px]"
        >
          {title}
        </h2>
        <p className="mt-1 text-muted">{text}</p>
      </div>
      <div className="flex flex-wrap gap-2.5">{children}</div>
      {notice}
    </>
  );
}

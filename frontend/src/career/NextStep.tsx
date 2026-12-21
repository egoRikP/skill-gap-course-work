import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, send } from '../api';
import { Button, ButtonLink } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState } from '../components/StateBox';
import { AttemptError } from '../diagnostics/AttemptError';
import type { Attempt } from '../diagnostics/types';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { formatCount } from '../format';
import { useApi } from '../useApi';
import type { Roadmap, RoadmapStep, SkillGap } from './types';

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
  if (attempt) {
    return (
      <StepText
        title={`Завершіть діагностику: ${attempt.topic.name}`}
        text="Надані відповіді збережено, можна продовжити з того самого питання."
      >
        <ButtonLink to="/goal/diagnostics">Продовжити діагностику</ButtonLink>
      </StepText>
    );
  }
  if (roadmap.status === 'NOT_GENERATED') {
    return roadmap.canGenerate ? (
      <GenerateStep />
    ) : (
      <StepText
        title="Пройдіть початкову діагностику"
        text="Щоб сформувати Roadmap, достатньо оцінити хоча б одну тему."
      >
        <ButtonLink to="/goal/diagnostics">До діагностики</ButtonLink>
      </StepText>
    );
  }
  // Незавершені кроки сервер повертає першими, за порядком виконання.
  const step = roadmap.steps.find(({ status }) => status === 'PENDING');
  if (!step) {
    return (
      <StepText
        title="Усі вимоги виконано"
        text="Діагностика підтвердила потрібний рівень з усіх тем. За бажання змініть ціль."
      >
        <ButtonLink to="/goal/skill-gap">Переглянути результат</ButtonLink>
      </StepText>
    );
  }
  if (step.type === 'DIAGNOSTIC') return <DiagnosticStep step={step} />;
  return (
    <StepText
      title={`Вивчіть тему: ${step.topic.name}`}
      text={`Підтверджено рівень ${step.confirmedLevel}, потрібен ${step.targetLevel}. Після навчання пройдіть діагностику ще раз.`}
    >
      <ButtonLink to={`/goal/topics/${step.topic.key}`}>Вивчати</ButtonLink>
    </StepText>
  );
}

function DiagnosticStep({ step: { topic, targetLevel } }: { step: RoadmapStep }) {
  const navigate = useNavigate();
  const openDiagnostics = () => void navigate('/goal/diagnostics');
  const action = useAttemptAction(openDiagnostics);
  return (
    <StepText
      title={`Оцініть тему: ${topic.name}`}
      text={`Рівень ще невідомий, для цілі потрібен ${targetLevel}.`}
      notice={<AttemptError action={action} />}
    >
      <Button
        disabled={action.isPending}
        onClick={() => void action.run('', { topic: topic.key }, openDiagnostics)}
      >
        Пройти діагностику
      </Button>
    </StepText>
  );
}

function GenerateStep() {
  const navigate = useNavigate();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setError(null);
    setIsPending(true);
    try {
      await send('POST', '/career/roadmap');
      await navigate('/goal/roadmap');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося сформувати Roadmap.');
      setIsPending(false);
    }
  };

  return (
    <StepText
      title="Сформуйте Roadmap"
      text="Результатів діагностики вже достатньо. Неоцінені теми увійдуть до неї як діагностика."
      notice={error && <ErrorNotice>{error}</ErrorNotice>}
    >
      <Button disabled={isPending} onClick={() => void generate()}>
        {isPending ? 'Формуємо…' : 'Сформувати Roadmap'}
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

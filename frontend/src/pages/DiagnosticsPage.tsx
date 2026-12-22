import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { NoGoalState } from '../career/NoGoalState';
import type { CareerGoal, Roadmap } from '../career/types';
import { NARROW_WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState } from '../components/StateBox';
import { QuestionPanel } from '../diagnostics/QuestionPanel';
import { ResultPanel } from '../diagnostics/ResultPanel';
import type { Attempt } from '../diagnostics/types';
import type { DiagnosticsState } from '../diagnostics/useOpenDiagnostics';
import { useApi } from '../useApi';

/** Екран тесту та його результату. Теми обирають на сторінці «Мій розвиток». */
export function DiagnosticsPage() {
  // Новий key перечитує ціль і спробу, коли стан на сервері змінився без цієї сторінки.
  const [version, setVersion] = useState(0);
  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <title>Перевірка знань — Skill-Gap</title>
      <Loader key={version} onStale={() => setVersion(version + 1)} />
    </div>
  );
}

function Loader({ onStale }: { onStale: () => void }) {
  const goal = useApi<{ goal: CareerGoal | null }>('/career/goal');
  const roadmap = useApi<{ roadmap: Roadmap | null }>('/career/roadmap');
  const active = useApi<{ attempt: Attempt | null }>('/diagnostics/attempts/active');

  if (goal.status === 'error' || roadmap.status === 'error' || active.status === 'error') {
    return (
      <>
        <PageHeading title="Перевірка знань" />
        <Panel>
          <LoadError
            title="Не вдалося завантажити перевірку"
            note="Надані відповіді збережено."
            retry={onStale}
          />
        </Panel>
      </>
    );
  }
  if (goal.status === 'loading' || roadmap.status === 'loading' || active.status === 'loading') {
    return <LoadingState />;
  }
  if (!goal.data.goal) {
    return (
      <>
        <PageHeading title="Перевірка знань" />
        <NoGoalState message="Теми для перевірки залежать від професії та рівня." />
      </>
    );
  }
  if (!active.data.attempt) return <Navigate to="/goal" replace />;
  return (
    <Diagnostics
      initialTopics={goal.data.goal.initialTopics}
      hasPlan={roadmap.data.roadmap !== null && roadmap.data.roadmap.status !== 'NOT_GENERATED'}
      activeAttempt={active.data.attempt}
      onStale={onStale}
    />
  );
}

interface DiagnosticsProps {
  initialTopics: CareerGoal['initialTopics'];
  hasPlan: boolean;
  activeAttempt: Attempt;
  onStale: () => void;
}

function Diagnostics({ initialTopics, hasPlan, activeAttempt, onStale }: DiagnosticsProps) {
  const navigate = useNavigate();
  const from = (useLocation().state as DiagnosticsState | null)?.from ?? '/goal';
  const [topics, setTopics] = useState(initialTopics);
  const [attempt, setAttempt] = useState(activeAttempt);

  const change = (changed: Attempt) => {
    setAttempt(changed);
    if (changed.status !== 'COMPLETED') return;
    setTopics(
      topics.map((topic) =>
        topic.key === changed.topic.key ? { ...topic, confirmedLevel: changed.level } : topic,
      ),
    );
  };

  if (attempt.question) {
    return (
      <>
        <PageHeading
          title="Перевірка знань"
          intro="Складність питань залежить від ваших відповідей. Якщо не знаєте, не вгадуйте. Відповіді зберігаються: продовжити можна пізніше."
        />
        <QuestionPanel
          key={`${attempt.id}-${attempt.question.id}`}
          attempt={attempt}
          question={attempt.question}
          exitTo={from}
          onChange={change}
          onAborted={() => void navigate(from, { replace: true })}
          onStale={onStale}
        />
      </>
    );
  }
  return (
    <>
      <PageHeading title="Результат перевірки" />
      <ResultPanel
        key={attempt.id}
        attempt={attempt}
        from={from}
        hasPlan={hasPlan}
        canGenerate={topics.some(({ confirmedLevel }) => confirmedLevel !== null)}
        // Сформований план сам визначає наступний крок.
        next={
          hasPlan
            ? undefined
            : topics.find(
                ({ key, confirmedLevel }) => confirmedLevel === null && key !== attempt.topic.key,
              )
        }
        onStart={change}
        onStale={onStale}
      />
    </>
  );
}

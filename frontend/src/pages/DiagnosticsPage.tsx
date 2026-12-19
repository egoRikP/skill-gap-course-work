import { useState } from 'react';
import type { CareerGoal } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadingState, StateBox } from '../components/StateBox';
import { QuestionPanel } from '../diagnostics/QuestionPanel';
import { ResultPanel } from '../diagnostics/ResultPanel';
import { TopicList } from '../diagnostics/TopicList';
import type { Attempt } from '../diagnostics/types';
import { useApi } from '../useApi';

export function DiagnosticsPage() {
  // Новий key перечитує ціль і спробу, коли стан на сервері змінився без цієї сторінки.
  const [version, setVersion] = useState(0);
  return (
    <div className={`${WRAP} py-7 sm:py-10`}>
      <title>Початкова діагностика — Skill-Gap</title>
      <PageHeading
        title="Початкова діагностика"
        intro="Складність питань змінюється залежно від ваших відповідей. Якщо не знаєте відповіді, не вгадуйте."
      />
      <Loader key={version} onStale={() => setVersion(version + 1)} />
    </div>
  );
}

function Loader({ onStale }: { onStale: () => void }) {
  const goal = useApi<{ goal: CareerGoal | null }>('/career/goal');
  const active = useApi<{ attempt: Attempt | null }>('/diagnostics/attempts/active');

  if (goal.status === 'error' || active.status === 'error') {
    return (
      <Panel>
        <StateBox
          role="alert"
          heading="h2"
          icon="alert"
          title="Не вдалося завантажити діагностику"
          message="Перевірте підключення та повторіть спробу. Надані відповіді збережено."
          action={
            <Button variant="secondary" onClick={onStale}>
              Спробувати ще раз
            </Button>
          }
        />
      </Panel>
    );
  }
  if (goal.status === 'loading' || active.status === 'loading') return <LoadingState />;
  if (!goal.data.goal) {
    return (
      <Panel>
        <StateBox
          heading="h2"
          icon="checklist"
          title="Спершу оберіть ціль"
          message="Теми для діагностики залежать від професії та рівня."
          action={<ButtonLink to="/goal">Обрати ціль</ButtonLink>}
        />
      </Panel>
    );
  }
  return (
    <Diagnostics
      initialTopics={goal.data.goal.initialTopics}
      activeAttempt={active.data.attempt}
      onStale={onStale}
    />
  );
}

interface DiagnosticsProps {
  initialTopics: CareerGoal['initialTopics'];
  activeAttempt: Attempt | null;
  onStale: () => void;
}

function Diagnostics({ initialTopics, activeAttempt, onStale }: DiagnosticsProps) {
  const [topics, setTopics] = useState(initialTopics);
  const [attempt, setAttempt] = useState(activeAttempt);
  const [hasLeftAttempt, setHasLeftAttempt] = useState(false);

  const change = (changed: Attempt) => {
    setAttempt(changed);
    if (changed.status !== 'COMPLETED') return;
    setTopics(
      topics.map((topic) =>
        topic.key === changed.topic.key ? { ...topic, confirmedLevel: changed.level } : topic,
      ),
    );
  };
  const close = () => {
    setAttempt(null);
    setHasLeftAttempt(true);
  };

  if (!attempt) {
    return (
      <TopicList
        topics={topics}
        onStart={change}
        onStale={onStale}
        focusOnMount={hasLeftAttempt}
      />
    );
  }
  if (attempt.question) {
    return (
      <QuestionPanel
        key={`${attempt.id}-${attempt.question.id}`}
        attempt={attempt}
        question={attempt.question}
        onChange={change}
        onAborted={close}
        onStale={onStale}
      />
    );
  }
  return (
    <ResultPanel
      attempt={attempt}
      topic={topics.find(({ key }) => key === attempt.topic.key)}
      next={topics.find(
        ({ key, confirmedLevel }) => confirmedLevel === null && key !== attempt.topic.key,
      )}
      onStart={change}
      onClose={close}
      onStale={onStale}
    />
  );
}

import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { NoGoalState } from '../career/NoGoalState';
import { SHOW_MAP, type SkillGap } from '../career/types';
import { BackLink } from '../components/BackLink';
import { Button, ButtonLink } from '../components/Button';
import { NARROW_WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { ProgressBar } from '../components/ProgressBar';
import { LoadError, LoadingState } from '../components/StateBox';
import { QuestionForm } from '../diagnostics/QuestionForm';
import { StartIntro } from '../diagnostics/StartIntro';
import type { StartCheck, StartQuestion } from '../diagnostics/types';
import { useStartCheckAction } from '../diagnostics/useStartCheckAction';
import { useApi } from '../useApi';

/** Коротка перевірка всієї цілі; після неї відкривається дорожня карта. */
export function StartCheckPage() {
  // Новий key перечитує перевірку, коли стан на сервері змінився без цієї сторінки.
  const [version, setVersion] = useState(0);
  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <title>Стартова перевірка — Skill-Gap</title>
      <BackLink to="/goal">Мій розвиток</BackLink>
      <PageHeading title="Стартова перевірка" />
      <Loader key={version} onStale={() => setVersion(version + 1)} />
    </div>
  );
}

function Loader({ onStale }: { onStale: () => void }) {
  const skillGap = useApi<{ skillGap: SkillGap | null }>('/career/skill-gap');
  const startCheck = useApi<{ startCheck: StartCheck | null }>('/diagnostics/start-check');

  if (skillGap.status === 'error' || startCheck.status === 'error') {
    return (
      <Panel>
        <LoadError
          title="Не вдалося завантажити перевірку"
          note="Надані відповіді збережено."
          retry={onStale}
        />
      </Panel>
    );
  }
  if (skillGap.status === 'loading' || startCheck.status === 'loading') return <LoadingState />;
  if (!skillGap.data.skillGap) {
    return <NoGoalState message="Теми для перевірки залежать від професії та рівня." />;
  }
  return (
    <Check
      initial={startCheck.data.startCheck}
      topics={skillGap.data.skillGap.topics.filter(({ gap }) => gap === null)}
      onStale={onStale}
    />
  );
}

interface CheckProps {
  initial: StartCheck | null;
  topics: SkillGap['topics'];
  onStale: () => void;
}

function Check({ initial, topics, onStale }: CheckProps) {
  const [check, setCheck] = useState(initial);
  if (!check) {
    // Усі теми вже оцінено: перевіряти нічого.
    if (topics.length === 0) return <Navigate to="/goal" replace />;
    return <StartIntro topics={topics} onStarted={setCheck} onStale={onStale} />;
  }
  if (!check.question) return <Navigate to="/goal" replace state={SHOW_MAP} />;
  return (
    <Question
      // Після кожної відповіді форма починається з чистого вибору.
      key={check.question.id}
      check={check}
      question={check.question}
      onChange={setCheck}
      onStale={onStale}
    />
  );
}

interface QuestionProps {
  check: StartCheck;
  question: StartQuestion;
  onChange: (check: StartCheck) => void;
  onStale: () => void;
}

function Question({ check, question, onChange, onStale }: QuestionProps) {
  const navigate = useNavigate();
  const { run, isPending, error } = useStartCheckAction(
    (next) => (next.question ? onChange(next) : void navigate('/goal', { replace: true, state: SHOW_MAP })),
    onStale,
  );
  return (
    <Panel aria-labelledby="start-topic">
      <div className="grid gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="start-topic" className="text-lg font-bold tracking-tight">
            {question.topic}
          </h2>
          <p className="text-sm text-muted">
            Питання {check.answeredCount + 1}, усього не більше {check.maxQuestions}
          </p>
        </div>
        <div className="flex">
          <ProgressBar share={check.answeredCount / check.maxQuestions} />
        </div>
      </div>
      <QuestionForm
        question={question}
        isPending={isPending}
        error={error}
        onAnswer={(selected) => void run('/answers', { questionId: question.id, selected })}
      />
      <div className="border-t border-line px-5 py-3 sm:px-6">
        <div className="-mx-4 flex flex-wrap">
          <Button
            variant="quiet"
            disabled={isPending}
            onClick={() => void run('/skip', { questionId: question.id })}
          >
            Пропустити тему: не вивчав
          </Button>
          {check.canFinish && (
            <Button variant="quiet" disabled={isPending} onClick={() => void run('/finish')}>
              Завершити й показати карту
            </Button>
          )}
          <ButtonLink to="/goal" variant="quiet">
            Продовжити пізніше
          </ButtonLink>
        </div>
      </div>
    </Panel>
  );
}

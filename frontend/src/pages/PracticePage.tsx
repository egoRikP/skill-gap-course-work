import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { ApiError, send } from '../api';
import type { Practice, PracticeResult } from '../career/practice';
import { Badge } from '../components/Badge';
import { BackLink } from '../components/BackLink';
import { Button, ButtonLink } from '../components/Button';
import { CodeText } from '../components/CodeText';
import { ExternalLink } from '../components/ExternalLink';
import { NARROW_WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { QuestionForm } from '../diagnostics/QuestionForm';
import { AttemptError } from '../diagnostics/AttemptError';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { useOpenDiagnostics } from '../diagnostics/useOpenDiagnostics';
import { formatShare } from '../format';
import { useApi } from '../useApi';

export function PracticePage() {
  const { key = '' } = useParams();
  // Новий key починає практику спочатку й перечитує питання.
  const [round, setRound] = useState(0);
  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <title>Практика — Skill-Gap</title>
      <Loader key={`${key} ${round}`} topicKey={key} onRestart={() => setRound(round + 1)} />
    </div>
  );
}

const apiPath = (topicKey: string) =>
  `/career/roadmap/topics/${encodeURIComponent(topicKey)}/practice`;

function Loader({ topicKey, onRestart }: { topicKey: string; onRestart: () => void }) {
  const state = useApi<{ practice: Practice | null }>(apiPath(topicKey));

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <LoadError heading="h1" title="Не вдалося завантажити практику" retry={state.retry} />;
  }
  const { practice } = state.data;
  if (!practice) {
    return (
      <StateBox
        icon="search"
        title="Теми немає у вашій дорожній карті"
        message="Практика доступна для тем із поточної карти."
        action={<ButtonLink to="/goal">До мого розвитку</ButtonLink>}
      />
    );
  }
  return (
    <>
      <BackLink to={`/goal/topics/${practice.topic.key}`}>Тема й матеріали</BackLink>
      <PageHeading
        title={`Практика: ${practice.topic.name}`}
        intro="Потренуйтеся перед перевіркою знань. Практика не змінює ваш рівень."
      />
      {practice.questions.length === 0 ? (
        <Panel>
          <StateBox
            heading="h2"
            icon="inbox"
            title="Практичних питань поки немає"
            message="Можна повернутися до матеріалів теми або перевірити знання."
            action={
              <ButtonLink to={`/goal/topics/${practice.topic.key}`}>До матеріалів</ButtonLink>
            }
          />
        </Panel>
      ) : (
        <PracticeTest practice={practice} onRestart={onRestart} />
      )}
    </>
  );
}

function PracticeTest({ practice, onRestart }: { practice: Practice; onRestart: () => void }) {
  const { topic, revision, questions } = practice;
  const [answers, setAnswers] = useState<{ questionId: number; selected: string[] }[]>([]);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [isChanged, setIsChanged] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (result) return <Result topic={topic} result={result} onRestart={onRestart} />;
  if (isChanged) {
    return (
      <Panel>
        <StateBox
          role="alert"
          heading="h2"
          icon="reset"
          title="Питання оновилися"
          message="Поки ви відповідали, набір питань змінився."
          action={<Button onClick={onRestart}>Почати знову</Button>}
        />
      </Panel>
    );
  }

  const question = questions[answers.length]!;
  const isLast = answers.length === questions.length - 1;

  const answer = async (selected: string[]) => {
    const given = [...answers, { questionId: question.id, selected }];
    if (!isLast) return setAnswers(given);
    setError(null);
    setIsPending(true);
    try {
      const response = await send<{ result: PracticeResult }>('POST', apiPath(topic.key), {
        revision,
        answers: given,
      });
      setResult(response.result);
    } catch (cause) {
      setIsPending(false);
      if (cause instanceof ApiError && cause.code === 'PRACTICE_CHANGED') return setIsChanged(true);
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося перевірити відповіді.');
    }
  };

  return (
    <Panel aria-labelledby="practice-progress">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-4 sm:px-6">
        <h2 id="practice-progress" className="text-lg font-bold tracking-tight">
          Питання {answers.length + 1} з {questions.length}
        </h2>
        <p className="text-sm text-muted">Відповіді перевіримо в кінці</p>
      </div>
      <QuestionForm
        key={question.id}
        question={question}
        isPending={isPending}
        error={error}
        submitLabel={isLast ? 'Завершити' : 'Далі'}
        onAnswer={(selected) => void answer(selected)}
      />
    </Panel>
  );
}

function Result({
  topic,
  result,
  onRestart,
}: {
  topic: Practice['topic'];
  result: PracticeResult;
  onRestart: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="grid gap-4">
      <Panel aria-labelledby="practice-result" className="grid gap-4 p-5 sm:p-6">
        <div>
          <p className="text-sm text-muted">Результат практики</p>
          <h2
            id="practice-result"
            ref={heading}
            tabIndex={-1}
            className="mt-0.5 text-xl font-bold tracking-tight outline-none sm:text-[23px]"
          >
            Правильно {result.correctCount} з {result.total} (
            {formatShare(result.correctCount / result.total)})
          </h2>
        </div>
        <p className="text-muted">
          Ваш рівень не змінився. Щоб оновити його, перевірте знання.
        </p>
        <DiagnoseAction topicKey={topic.key}>
          <Button variant="secondary" onClick={onRestart}>
            Практика ще раз
          </Button>
          <ButtonLink to={`/goal/topics/${topic.key}`} variant="secondary">
            До матеріалів
          </ButtonLink>
        </DiagnoseAction>
      </Panel>
      <ol className="grid gap-4">
        {result.questions.map((question, index) => (
          <li key={question.id}>
            <QuestionReview question={question} position={index + 1} />
          </li>
        ))}
      </ol>
      <Panel aria-labelledby="after-title" className="grid gap-4 p-5 sm:p-6">
        <h2 id="after-title" className="text-lg font-bold tracking-tight">
          Готові підтвердити рівень?
        </h2>
        <DiagnoseAction topicKey={topic.key} />
      </Panel>
    </div>
  );
}

/** Головна дія після практики; помилка з'являється під нею. */
function DiagnoseAction({ topicKey, children }: { topicKey: string; children?: ReactNode }) {
  const openDiagnostics = useOpenDiagnostics();
  const action = useAttemptAction(openDiagnostics);
  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <Button
          disabled={action.isPending}
          onClick={() => void action.run('', { topic: topicKey }, openDiagnostics)}
        >
          Перевірити знання
        </Button>
        {children}
      </div>
      <AttemptError action={action} />
    </>
  );
}

function QuestionReview({
  question,
  position,
}: {
  question: PracticeResult['questions'][number];
  position: number;
}) {
  const { prompt, options, selected, correct, isCorrect, explanation, source } = question;
  const verdict = isCorrect ? 'Правильно' : selected.length === 0 ? 'Пропущено' : 'Неправильно';
  return (
    <Panel aria-label={`Питання ${position}`} className="grid gap-3 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">Питання {position}</p>
        <Badge tone={isCorrect ? 'accent' : 'danger'}>{verdict}</Badge>
      </div>
      <div className="min-w-0 font-semibold break-words">
        <CodeText>{prompt}</CodeText>
      </div>
      <ul className="grid gap-2">
        {options.map(({ key, text }) => {
          const isRight = correct.includes(key);
          const isSelected = selected.includes(key);
          const notes = [isSelected && 'ваш вибір', isRight && 'правильна відповідь'].filter(
            Boolean,
          );
          return (
            <li
              key={key}
              className={`min-w-0 rounded-control border px-3.5 py-2.5 break-words ${
                isRight
                  ? 'border-gap bg-tint'
                  : isSelected
                    ? 'border-danger-line bg-danger-tint'
                    : 'border-line'
              }`}
            >
              <CodeText>{text}</CodeText>
              {notes.length > 0 && (
                <p className="text-sm font-semibold text-muted-strong first-letter:uppercase">
                  {notes.join(', ')}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {explanation && (
        <div className="min-w-0 break-words">
          <CodeText>{explanation}</CodeText>
        </div>
      )}
      <p className="text-sm text-muted">
        Джерело: <ExternalLink url={source}>{new URL(source).hostname}</ExternalLink>
      </p>
    </Panel>
  );
}

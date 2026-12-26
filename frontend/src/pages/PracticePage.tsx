import { useEffect, useRef, useState } from 'react';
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
        intro="Після кожної відповіді побачите пояснення. Практика не змінює ваш рівень."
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
  // Результат усіх наданих відповідей: сервер щоразу перевіряє їх разом.
  const [result, setResult] = useState<PracticeResult | null>(null);
  /** Номер питання на екрані; після останнього — підсумок. */
  const [index, setIndex] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const [isChanged, setIsChanged] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  const question = questions[index];
  if (!question) return result && <Summary topic={topic} result={result} onRestart={onRestart} />;

  const progress = `Питання ${index + 1} з ${questions.length}`;
  const reviewed = answers.length > index ? result?.questions[index] : undefined;
  if (reviewed) {
    return (
      <QuestionReview
        key={question.id}
        question={reviewed}
        progress={progress}
        nextLabel={index === questions.length - 1 ? 'Завершити' : 'Наступне питання'}
        onNext={() => setIndex(index + 1)}
      />
    );
  }

  const answer = async (selected: string[]) => {
    const given = [...answers, { questionId: question.id, selected }];
    setError(null);
    setIsPending(true);
    try {
      const response = await send<{ result: PracticeResult }>('POST', apiPath(topic.key), {
        revision,
        answers: given,
      });
      setAnswers(given);
      setResult(response.result);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'PRACTICE_CHANGED') return setIsChanged(true);
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося перевірити відповідь.');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Panel aria-labelledby="practice-progress">
      <h2
        id="practice-progress"
        className="border-b border-line px-5 py-4 text-lg font-bold tracking-tight sm:px-6"
      >
        {progress}
      </h2>
      <QuestionForm
        key={question.id}
        question={question}
        isPending={isPending}
        error={error}
        submitLabel="Перевірити відповідь"
        onAnswer={(selected) => void answer(selected)}
      />
    </Panel>
  );
}

function noteOf(isSelected: boolean, isRight: boolean): string | null {
  if (isSelected) return isRight ? 'Ваша відповідь, правильна' : 'Ваша відповідь';
  return isRight ? 'Правильна відповідь' : null;
}

/** Розбір щойно наданої відповіді. */
function QuestionReview({
  question,
  progress,
  nextLabel,
  onNext,
}: {
  question: PracticeResult['questions'][number];
  progress: string;
  nextLabel: string;
  onNext: () => void;
}) {
  const { prompt, options, selected, correct, isCorrect, explanation, source } = question;
  const verdict = isCorrect ? 'Правильно' : selected.length === 0 ? 'Пропущено' : 'Неправильно';
  // Розбір замінює форму разом із кнопкою, тому фокус переводимо на вердикт.
  const header = useRef<HTMLDivElement>(null);
  useEffect(() => header.current?.focus(), []);

  return (
    <Panel aria-labelledby="practice-progress">
      <div
        ref={header}
        tabIndex={-1}
        className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 outline-none sm:px-6"
      >
        <h2 id="practice-progress" className="text-lg font-bold tracking-tight">
          {progress}
        </h2>
        <Badge tone={isCorrect ? 'success' : selected.length === 0 ? 'neutral' : 'danger'}>
          {verdict}
        </Badge>
      </div>
      <div className="grid gap-4 p-5 sm:p-6">
        <div className="min-w-0 font-semibold break-words sm:text-base">
          <CodeText>{prompt}</CodeText>
        </div>
        <ul className="grid min-w-0 gap-2">
          {options.map(({ key, text }) => {
            const isRight = correct.includes(key);
            const isSelected = selected.includes(key);
            const note = noteOf(isSelected, isRight);
            return (
              <li
                key={key}
                className={`min-w-0 rounded-control border px-3.5 py-2.5 break-words ${
                  isRight
                    ? 'border-success-line bg-success-tint'
                    : isSelected
                      ? 'border-danger-line bg-danger-tint'
                      : 'border-line'
                }`}
              >
                <CodeText>{text}</CodeText>
                {note && (
                  <p
                    className={`mt-1 text-sm font-semibold ${isRight ? 'text-success' : 'text-danger'}`}
                  >
                    {note}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <div className="grid min-w-0 gap-1.5 break-words">
          {explanation && (
            <>
              <h3 className="font-bold">Пояснення</h3>
              <CodeText>{explanation}</CodeText>
            </>
          )}
          <p className="text-sm text-muted">
            Джерело: <ExternalLink url={source}>{new URL(source).hostname}</ExternalLink>
          </p>
        </div>
        <div>
          <Button onClick={onNext}>{nextLabel}</Button>
        </div>
      </div>
    </Panel>
  );
}

/** Підсумок: головна дія залежить від результату, але перевірка доступна завжди. */
function Summary({
  topic,
  result,
  onRestart,
}: {
  topic: Practice['topic'];
  result: PracticeResult;
  onRestart: () => void;
}) {
  const openDiagnostics = useOpenDiagnostics();
  const action = useAttemptAction(openDiagnostics);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const isPerfect = result.correctCount === result.total;
  const check = (
    <Button
      variant={isPerfect ? 'primary' : 'secondary'}
      disabled={action.isPending}
      onClick={() => void action.run('', { topic: topic.key }, openDiagnostics)}
    >
      Перевірити знання
    </Button>
  );
  return (
    <Panel aria-labelledby="practice-result" className="grid gap-4 p-5 sm:p-6">
      <div>
        <p className="text-sm text-muted">Результат практики</p>
        <h2
          id="practice-result"
          ref={heading}
          tabIndex={-1}
          className="mt-0.5 text-xl font-bold tracking-tight outline-none sm:text-[23px]"
        >
          Правильно {result.correctCount} з {result.total}
        </h2>
      </div>
      <p className="text-muted">
        {isPerfect
          ? 'Тепер можна підтвердити рівень перевіркою знань.'
          : 'Перегляньте матеріал ще раз, а потім перевірте знання.'}{' '}
        Практика не змінює ваш рівень.
      </p>
      <div className="flex flex-wrap gap-2.5">
        {isPerfect && check}
        <ButtonLink
          to={`/goal/topics/${topic.key}`}
          variant={isPerfect ? 'secondary' : 'primary'}
        >
          До матеріалів
        </ButtonLink>
        {!isPerfect && check}
        <Button variant="quiet" onClick={onRestart}>
          Практика ще раз
        </Button>
      </div>
      <AttemptError action={action} />
    </Panel>
  );
}

import type { ReactNode } from 'react';
import { Button, ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';
import { LevelScale } from '../components/LevelScale';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import type { Attempt } from '../diagnostics/types';
import { useDiagnosticsState } from '../diagnostics/useOpenDiagnostics';
import { PrintedPriority } from './PriorityDetails';
import { initialReason, stepReason } from './reason';
import type { StartCheck } from './TopicCard';
import type { InitialTopic, Roadmap, SkillGap, SkillGapTopic } from './types';
import { useGenerateRoadmap } from './useGenerateRoadmap';

interface CurrentStepProps {
  roadmap: Roadmap;
  skillGap: SkillGap;
  attempt: Attempt | null;
  /** Перша неоцінена початкова тема. */
  firstTopic: InitialTopic | undefined;
  check: StartCheck;
  onGenerated: (roadmap: Roadmap) => void;
  onChangeGoal: () => void;
}

/** Одна рекомендована дія за фактичним станом; незавершена перевірка має пріоритет. */
export function CurrentStep(props: CurrentStepProps) {
  const { roadmap, skillGap, attempt, firstTopic, check, onGenerated, onChangeGoal } = props;
  const diagnosticsState = useDiagnosticsState();
  const factsOf = (key: string) => {
    const topic = skillGap.topics.find((item) => item.key === key);
    const step = roadmap.steps.find((item) => item.topic.key === key);
    if (!topic) return null;
    return (
      <Facts
        topic={topic}
        priority={step?.priority ?? topic.priority}
        prerequisites={step?.prerequisites ?? []}
      />
    );
  };

  if (attempt) {
    return (
      <Step
        label="Продовжити перевірку"
        title={attempt.topic.name}
        facts={factsOf(attempt.topic.key)}
        text="Завершіть розпочату перевірку. Ваші відповіді збережено."
        action={
          <ButtonLink to="/goal/diagnostics" state={diagnosticsState}>
            Продовжити перевірку <Icon name="arrow" className="size-4" />
          </ButtonLink>
        }
      />
    );
  }
  if (roadmap.status === 'NOT_GENERATED') {
    if (roadmap.canGenerate) return <Generate onGenerated={onGenerated} />;
    if (!firstTopic) return null;
    return (
      <CheckStep
        topic={firstTopic}
        facts={factsOf(firstTopic.key)}
        text="Почніть із короткої перевірки знань: від 4 до 9 питань. Після неї можна сформувати дорожню карту."
        reason={initialReason(firstTopic.key, skillGap)}
        check={check}
      />
    );
  }
  // Незавершені кроки сервер повертає першими, за порядком виконання.
  const step = roadmap.steps.find(({ status }) => status === 'PENDING');
  if (!step) {
    return (
      <Step
        label="Ціль досягнуто"
        title="Усі вимоги виконано"
        text="Перевірки підтвердили потрібний рівень з усіх тем вашої цілі."
        action={<Button onClick={onChangeGoal}>Обрати нову ціль</Button>}
      />
    );
  }
  if (step.type === 'DIAGNOSTIC') {
    return (
      <CheckStep
        topic={step.topic}
        facts={factsOf(step.topic.key)}
        text="Ваш рівень ще невідомий. Перевірка покаже, чи треба вивчати тему."
        reason={stepReason(step, roadmap, skillGap)}
        check={check}
      />
    );
  }
  return (
    <Step
      label="Рекомендоване навчання"
      title={step.topic.name}
      text="Опрацюйте матеріали й потренуйтеся. Якщо вже знаєте тему, на її сторінці можна одразу перевірити знання знову."
      reason={stepReason(step, roadmap, skillGap)}
      facts={factsOf(step.topic.key)}
      action={
        <ButtonLink to={`/goal/topics/${step.topic.key}`}>
          Вивчити тему <Icon name="arrow" className="size-4" />
        </ButtonLink>
      }
    />
  );
}

function CheckStep({
  topic,
  text,
  reason,
  facts,
  check,
}: {
  topic: { key: string; name: string };
  text: string;
  reason: string[];
  facts: ReactNode;
  check: StartCheck;
}) {
  return (
    <Step
      label="Наступний крок"
      title={topic.name}
      text={text}
      reason={reason}
      facts={facts}
      action={
        <Button disabled={check.isPending} onClick={() => check.start(topic.key)}>
          Перевірити знання <Icon name="arrow" className="size-4" />
        </Button>
      }
      notice={check.noticeFor(topic.key)}
    />
  );
}

function Generate({ onGenerated }: { onGenerated: (roadmap: Roadmap) => void }) {
  const { generate, isPending, error } = useGenerateRoadmap(onGenerated);
  return (
    <Step
      label="Можна рухатися далі"
      title="Сформуйте дорожню карту"
      text="Ми розташуємо теми в рекомендованому порядку й відкриємо матеріали. Неоцінені теми теж увійдуть до карти."
      action={
        <Button disabled={isPending} onClick={() => void generate()}>
          {isPending ? 'Формуємо…' : 'Сформувати дорожню карту'}
        </Button>
      }
      notice={error && <ErrorNotice>{error}</ErrorNotice>}
    />
  );
}

/** Стан теми: у карті її немає, тож рівні й залежності показуємо тут, зокрема для друку. */
function Facts({
  topic,
  priority,
  prerequisites,
}: {
  topic: SkillGapTopic;
  priority: number;
  prerequisites: string[];
}) {
  return (
    <div className="mt-3 grid gap-1.5 text-sm text-muted">
      <p>{topic.skill}</p>
      <LevelScale current={topic.confirmedLevel} required={topic.requiredLevel} />
      {prerequisites.length > 0 && <p>Бажано спершу: {prerequisites.join(', ')}</p>}
      <PrintedPriority priority={priority} />
    </div>
  );
}

interface StepProps {
  /** Що це за дія: стан користувача, а не назва теми. */
  label: string;
  title: string;
  text: string;
  /** Чому рекомендуємо саме цю тему. */
  reason?: string[];
  facts?: ReactNode;
  action: ReactNode;
  notice?: ReactNode;
}

function Step({ label, title, text, reason = [], facts, action, notice }: StepProps) {
  return (
    <Panel
      aria-labelledby="current-step-title"
      className="grid break-inside-avoid gap-4 border-primary p-5 sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-6">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary">{label}</p>
          <h2
            id="current-step-title"
            className="mt-0.5 text-xl font-bold tracking-tight break-words sm:text-[23px]"
          >
            {title}
          </h2>
          <p className="mt-1 max-w-2xl text-muted">{text}</p>
          {facts}
          {reason.length > 0 && (
            <p className="mt-3 max-w-2xl text-sm text-muted">
              <strong className="font-semibold text-ink">Чому ця тема?</strong> {reason.join(' ')}
            </p>
          )}
        </div>
        <div className="grid print:hidden">{action}</div>
      </div>
      {notice}
    </Panel>
  );
}

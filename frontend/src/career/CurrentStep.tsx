import type { ReactNode } from 'react';
import { Button, ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';
import { ErrorNotice } from '../components/Notice';
import type { Attempt } from '../diagnostics/types';
import { useDiagnosticsState } from '../diagnostics/useOpenDiagnostics';
import { formatCount, formatShare } from '../format';
import { PrintedPriority } from './PriorityDetails';
import { stepReason } from './reason';
import { isPostponed, prerequisiteNote, stepAction, stepGain } from './step';
import type { Roadmap, RoadmapStep, SkillGap } from './types';
import { useGenerateRoadmap } from './useGenerateRoadmap';
import type { TopicCheck } from './useTopicCheck';

interface CurrentStepProps {
  roadmap: Roadmap;
  skillGap: SkillGap;
  attempt: Attempt | null;
  check: TopicCheck;
  onGenerated: (roadmap: Roadmap) => void;
  onChangeGoal: () => void;
  /** Перший рядок карти; без карти це окремий блок. */
  isRow?: boolean;
}

/** Одна рекомендована дія за фактичним станом; незавершена перевірка має пріоритет. */
export function CurrentStep(props: CurrentStepProps) {
  const { roadmap, skillGap, attempt, check, onGenerated, onChangeGoal, isRow = false } = props;
  const diagnosticsState = useDiagnosticsState();

  if (attempt) {
    const topic = skillGap.topics.find(({ key }) => key === attempt.topic.key);
    return (
      <Step
        isRow={isRow}
        label="Продовжити перевірку"
        title={attempt.topic.name}
        text="Завершіть розпочату перевірку. Ваші відповіді збережено."
        facts={topic && <Facts current={topic.confirmedLevel} required={topic.requiredLevel} />}
        action={
          <ButtonLink to="/goal/diagnostics" state={diagnosticsState}>
            Продовжити перевірку <Icon name="arrow" className="size-4" />
          </ButtonLink>
        }
      />
    );
  }
  if (roadmap.startCheck?.status === 'ACTIVE') {
    return (
      <Step
        isRow={isRow}
        label="Продовжити перевірку"
        title="Стартова перевірка"
        text="Ваші відповіді збережено. Продовжіть або завершіть раніше, щоб побачити дорожню карту."
        action={
          <ButtonLink to="/goal/start-check">
            Продовжити перевірку <Icon name="arrow" className="size-4" />
          </ButtonLink>
        }
      />
    );
  }
  if (roadmap.status === 'NOT_GENERATED') return <Generate onGenerated={onGenerated} />;

  // Незавершені кроки сервер повертає першими, за порядком виконання.
  const step = roadmap.steps.find(({ status }) => status === 'PENDING');
  if (!step) {
    return (
      <Step
        isRow={isRow}
        label="Ціль досягнуто"
        title="Усі вимоги виконано"
        text="Перевірки підтвердили потрібний рівень з усіх тем вашої цілі."
        action={<Button onClick={onChangeGoal}>Обрати нову ціль</Button>}
      />
    );
  }

  const topic = skillGap.topics.find(({ key }) => key === step.topic.key);
  const isAssessed = skillGap.topics.some(({ gap }) => gap !== null);
  const label = stepAction(step);
  const arrow = <Icon name="arrow" className="size-4" />;
  const checkButton = (text: string, isPrimary: boolean) => (
    <Button
      variant={isPrimary ? 'primary' : 'secondary'}
      disabled={check.isPending}
      onClick={() => check.start(step.topic.key)}
    >
      {text} {isPrimary && arrow}
    </Button>
  );
  return (
    <Step
      isRow={isRow}
      label="Наступний крок"
      title={step.topic.name}
      // Підсумок потрібен, доки повні перевірки не дали точніших даних.
      summary={
        roadmap.startCheck && !isAssessed
          ? `Стартову перевірку завершено. ${describeCoverage(roadmap.startCheck.checkedTopics, skillGap.topics.length)}`
          : undefined
      }
      text={describeStep(step)}
      facts={
        <>
          <Facts
            current={step.confirmedLevel}
            required={step.targetLevel}
            notes={[
              describeGrowth(step, topic?.potential, isAssessed ? skillGap.confirmedMatch : null),
              prerequisiteNote(step),
            ]}
          />
          <PrintedPriority priority={step.priority} />
        </>
      }
      reason={isPostponed(step) ? [] : stepReason(step, roadmap, skillGap)}
      action={
        step.type === 'LEARNING' ? (
          <>
            <ButtonLink to={`/goal/topics/${step.topic.key}`}>
              {label} {arrow}
            </ButtonLink>
            {checkButton(
              step.confirmedLevel === null ? 'Перевірити знання' : 'Перевірити знання знову',
              false,
            )}
          </>
        ) : (
          checkButton(label, true)
        )
      }
      notice={check.noticeFor(step.topic.key)}
    />
  );
}

/** Що дасть вивчення теми; match — null, доки відповідність не підтверджено. */
function describeGrowth(
  step: RoadmapStep,
  potential: number | undefined,
  match: number | null,
): string | null {
  const gain = stepGain(step, potential);
  if (!gain || match === null) return gain;
  return `Відповідність зросте з ${formatShare(match)} до ${formatShare(match + potential!)} після підтвердження рівня ${step.targetLevel}`;
}

const describeCoverage = (checked: number, total: number) =>
  checked === 0
    ? 'Карту складено за темами, які ви не вивчали.'
    : `Ви відповіли на питання з ${checked} із ${formatCount(total, ['теми', 'тем', 'тем'])}.`;

function describeStep({ signal, type }: RoadmapStep): string {
  switch (signal) {
    case 'NOT_STUDIED':
      return 'Ви ще не вивчали цю тему. Почніть з матеріалу, а після практики підтвердьте рівень.';
    case 'WEAK':
      return 'У стартовій перевірці ця тема викликала труднощі. Радимо почати з матеріалу, а після практики підтвердити рівень.';
    case 'MIXED':
      return 'Одна з двох стартових відповідей правильна. Повна перевірка покаже, чи варто повторити тему.';
    case 'GOOD':
      return 'На стартові питання ви відповіли правильно. Повна перевірка підтвердить рівень.';
    case 'DEFERRED':
      return 'Ви, схоже, знаєте цю тему. Повна перевірка підтвердить рівень.';
    default:
      return type === 'LEARNING'
        ? 'Опрацюйте матеріали й потренуйтеся, а потім перевірте знання знову.'
        : 'Ваш рівень ще невідомий. Перевірка покаже, чи треба вивчати тему.';
  }
}

function Generate({ onGenerated }: { onGenerated: (roadmap: Roadmap) => void }) {
  const { generate, isPending, error } = useGenerateRoadmap(onGenerated);
  return (
    <Step
      label="Можна рухатися далі"
      title="Сформуйте дорожню карту"
      text="Стартову перевірку вже пройдено. Ми розташуємо теми в рекомендованому порядку й відкриємо матеріали."
      action={
        <Button disabled={isPending} onClick={() => void generate()}>
          {isPending ? 'Формуємо…' : 'Сформувати дорожню карту'}
        </Button>
      }
      notice={error && <ErrorNotice>{error}</ErrorNotice>}
    />
  );
}

interface FactsProps {
  current: number | null;
  required: number;
  notes?: (string | null)[];
}

function Facts({ current, required, notes = [] }: FactsProps) {
  return (
    <p className="mt-1 text-sm text-muted">
      {current === null ? 'Рівень не оцінено' : `Ваш рівень: ${current}`} · потрібен {required}
      {notes.filter(Boolean).map((note) => ` · ${note}`)}
    </p>
  );
}

interface StepProps {
  isRow?: boolean;
  /** Що це за дія: стан користувача, а не назва теми. */
  label: string;
  title: string;
  /** Підсумок стартової перевірки. */
  summary?: string;
  text: string;
  /** Чому рекомендуємо саме цю тему. */
  reason?: string[];
  facts?: ReactNode;
  action: ReactNode;
  notice?: ReactNode;
}

function Step({
  isRow = false,
  label,
  title,
  summary,
  text,
  reason = [],
  facts,
  action,
  notice,
}: StepProps) {
  const Heading = isRow ? 'h3' : 'h2';
  return (
    <section
      aria-labelledby="current-step-title"
      className={`grid break-inside-avoid gap-x-6 gap-y-3 px-5 sm:grid-cols-[1fr_auto] sm:items-center sm:px-6 ${
        isRow
          ? 'border-l-4 border-primary bg-tint py-4 sm:pl-5'
          : 'rounded-panel border border-primary bg-surface py-5 sm:py-6'
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-primary">{label}</p>
        <Heading
          id="current-step-title"
          className="mt-0.5 text-lg font-bold tracking-tight break-words sm:text-xl"
        >
          {title}
        </Heading>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          {summary && `${summary} `}
          {text}
        </p>
        {facts}
        {reason.length > 0 && (
          <details className="group -mb-2 text-sm text-muted print:hidden">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-primary [&::-webkit-details-marker]:hidden">
              Чому ця тема?
              <Icon name="down" className="size-4 group-open:rotate-180" />
            </summary>
            <p className="max-w-2xl pb-2">{reason.join(' ')}</p>
          </details>
        )}
      </div>
      <div className="grid gap-2 print:hidden">{action}</div>
      {notice && <div className="col-span-full">{notice}</div>}
    </section>
  );
}

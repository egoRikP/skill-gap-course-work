import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';
import { ErrorNotice } from '../components/Notice';
import type { Attempt } from '../diagnostics/types';
import { useDiagnosticsState } from '../diagnostics/useOpenDiagnostics';
import { formatShare } from '../format';
import { PrintedPriority } from './PriorityDetails';
import { stepReason } from './reason';
import { CARD_LINK } from './TopicRow';
import {
  checkLabel,
  isPostponed,
  levelFacts,
  prerequisiteNote,
  stepAction,
  stepGain,
  stepState,
} from './step';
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
  /** Перша картка карти; без карти це окремий блок. */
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
        facts={topic && <Facts items={[levelFacts(topic.confirmedLevel, topic.requiredLevel)]} />}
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
  if (roadmap.status === 'NOT_GENERATED') {
    return <Generate hasStartCheck={roadmap.startCheck !== null} onGenerated={onGenerated} />;
  }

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
  const text = isPostponed(step) ? describeStep(step) : stepState(step);
  const level = levelFacts(step.confirmedLevel, step.targetLevel);
  const label = stepAction(step);
  const topicPath = `/goal/topics/${step.topic.key}`;
  const arrow = <Icon name="arrow" className="size-4" />;
  const checkButton = (text: string, isPrimary: boolean) => (
    <Button
      variant={isPrimary ? 'primary' : 'quiet'}
      className={isPrimary ? '' : 'text-primary'}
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
      to={topicPath}
      text={text}
      facts={
        <Facts
          items={[
            text === level ? null : level,
            describeGrowth(step, topic?.potential, isAssessed ? skillGap.confirmedMatch : null),
            prerequisiteNote(step),
          ]}
        />
      }
      printed={<PrintedPriority priority={step.priority} />}
      reason={
        isPostponed(step) ? [] : [describeStep(step), ...stepReason(step, roadmap, skillGap)]
      }
      action={
        step.type === 'LEARNING' ? (
          <>
            <ButtonLink to={topicPath}>
              {label} {arrow}
            </ButtonLink>
            {checkButton(checkLabel(step), false)}
          </>
        ) : (
          <>
            {checkButton(label, true)}
            <ButtonLink to={topicPath} variant="quiet" className="text-primary">
              Відкрити тему
            </ButtonLink>
          </>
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
  return `Відповідність зросте з ${formatShare(match)} до ${formatShare(match + potential!)} після підтвердження рівня ${step.targetLevel}.`;
}

/** Одне речення: чому така дія. */
function describeStep({ signal, type }: RoadmapStep): string {
  switch (signal) {
    case 'NOT_STUDIED':
      return 'Ви ще не вивчали цю тему, почніть із матеріалу.';
    case 'WEAK':
      return 'На старті тема викликала труднощі, почніть із матеріалу.';
    case 'MIXED':
      return 'На старті правильна одна відповідь із двох, повна перевірка уточнить рівень.';
    case 'GOOD':
    case 'DEFERRED':
      return 'Ви, схоже, знаєте цю тему, повна перевірка підтвердить рівень.';
    default:
      return type === 'LEARNING'
        ? 'Тут є прогалина: опрацюйте матеріал, а потім перевірте знання знову.'
        : 'Рівень ще невідомий, перевірка покаже, чи треба вивчати тему.';
  }
}

interface GenerateProps {
  hasStartCheck: boolean;
  onGenerated: (roadmap: Roadmap) => void;
}

function Generate({ hasStartCheck, onGenerated }: GenerateProps) {
  const { generate, isPending, error } = useGenerateRoadmap(onGenerated);
  return (
    <Step
      label="Можна рухатися далі"
      title="Сформуйте дорожню карту"
      text={`${hasStartCheck ? 'Стартову перевірку вже пройдено' : 'Рівень з усіх тем уже визначено, стартова перевірка не потрібна'}. Ми розташуємо теми в рекомендованому порядку й відкриємо матеріали.`}
      action={
        <Button disabled={isPending} onClick={() => void generate()}>
          {isPending ? 'Формуємо…' : 'Сформувати дорожню карту'}
        </Button>
      }
      notice={error && <ErrorNotice>{error}</ErrorNotice>}
    />
  );
}

function Facts({ items }: { items: (string | null)[] }) {
  const text = items.filter(Boolean).join(' ');
  return text && <p className="mt-1 text-sm text-muted">{text}</p>;
}

interface StepProps {
  isRow?: boolean;
  /** Що це за дія: стан користувача, а не назва теми. */
  label: string;
  title: string;
  /** Сторінка теми: на неї веде вся картка. */
  to?: string;
  text: string;
  /** Чому рекомендуємо саме цю тему. */
  reason?: string[];
  facts?: ReactNode;
  /** Лише для друкованого звіту. */
  printed?: ReactNode;
  action: ReactNode;
  notice?: ReactNode;
}

function Step({
  isRow = false,
  label,
  title,
  to,
  text,
  reason = [],
  facts,
  printed,
  action,
  notice,
}: StepProps) {
  const Heading = isRow ? 'h3' : 'h2';
  return (
    <section
      aria-labelledby="current-step-title"
      className={`relative grid break-inside-avoid gap-x-6 gap-y-3 rounded-panel border sm:grid-cols-[1fr_auto] sm:items-center ${
        isRow
          ? 'border-gap bg-tint px-4 py-3 sm:px-5'
          : 'border-primary bg-surface p-5 sm:p-6'
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-primary">{label}</p>
        <Heading
          id="current-step-title"
          className="mt-0.5 text-lg font-bold tracking-tight break-words sm:text-xl"
        >
          {to ? (
            <Link to={to} className={`hover:text-primary ${CARD_LINK}`}>
              {title}
            </Link>
          ) : (
            title
          )}
        </Heading>
        <p className="mt-1 max-w-2xl text-sm text-muted">{text}</p>
        {reason.length > 0 ? (
          <>
            <details className="group relative z-1 -mb-2 w-fit text-sm text-muted print:hidden">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-primary [&::-webkit-details-marker]:hidden">
                Чому ця тема?
                <Icon name="down" className="size-4 group-open:rotate-180" />
              </summary>
              <div className="max-w-2xl pb-2">
                <p>{reason.join(' ')}</p>
                {facts}
              </div>
            </details>
            <div className="hidden print:block">{facts}</div>
          </>
        ) : (
          facts
        )}
        {printed}
      </div>
      <div className="relative z-1 grid gap-2 print:hidden">{action}</div>
      {notice && <div className="relative z-1 col-span-full">{notice}</div>}
    </section>
  );
}

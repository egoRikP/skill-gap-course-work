import { useEffect, useRef, useState, type Ref } from 'react';
import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState } from '../components/StateBox';
import { AttemptError } from '../diagnostics/AttemptError';
import type { Attempt } from '../diagnostics/types';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { useOpenDiagnostics } from '../diagnostics/useOpenDiagnostics';
import { formatCount, formatDate } from '../format';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';
import { CompletedTopics } from './CompletedTopics';
import { CurrentStep } from './CurrentStep';
import { GoalSkills } from './GoalSkills';
import { PriorityDetails } from './PriorityDetails';
import { Progress } from './Progress';
import { TopicCard, type StartCheck, type TopicCardProps } from './TopicCard';
import type { CareerGoal, Roadmap, SkillGap } from './types';

interface DevelopmentProps {
  goal: CareerGoal;
  /** Сюди переходить фокус після збереження цілі. */
  headingRef: Ref<HTMLHeadingElement>;
  onChangeGoal: () => void;
}

/** Ціль, прогрес, поточний крок, дорожня карта й завершені теми. */
export function Development(props: DevelopmentProps) {
  const [version, setVersion] = useState(0);
  return <Loader key={version} {...props} retry={() => setVersion(version + 1)} />;
}

function Loader({ goal, headingRef, onChangeGoal, retry }: DevelopmentProps & { retry: () => void }) {
  const skillGapState = useApi<{ skillGap: SkillGap | null }>('/career/skill-gap');
  const roadmapState = useApi<{ roadmap: Roadmap | null }>('/career/roadmap');
  const activeState = useApi<{ attempt: Attempt | null }>('/diagnostics/attempts/active');
  const states = [skillGapState, roadmapState, activeState];
  const isLoading = states.some(({ status }) => status === 'loading');
  const skillGap = skillGapState.status === 'success' ? skillGapState.data.skillGap : null;
  const roadmap = roadmapState.status === 'success' ? roadmapState.data.roadmap : null;
  const isReady = !isLoading && activeState.status === 'success' && skillGap && roadmap;

  return (
    <div className="grid gap-4 sm:gap-5">
      <Panel aria-labelledby="goal-title" className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-line pb-4">
          <div className="min-w-0">
            <p className="text-sm text-muted">Поточна професійна ціль</p>
            <h2
              id="goal-title"
              ref={headingRef}
              tabIndex={-1}
              className="mt-0.5 text-xl font-bold tracking-tight outline-none sm:text-[23px]"
            >
              {goal.profession.name} · {LEVEL_NAMES[goal.level]}
            </h2>
            <p className="hidden text-sm text-muted print:block">
              Звіт сформовано {formatDate(new Date())}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            {isReady && skillGap.topics.some(({ gap }) => gap !== null) && (
              <Button variant="quiet" onClick={() => window.print()}>
                Друк
              </Button>
            )}
            <Button variant="secondary" onClick={onChangeGoal}>
              Змінити ціль
            </Button>
          </div>
        </div>
        {isReady ? (
          <div className="grid gap-5 lg:grid-cols-[2fr_3fr] lg:gap-6">
            <Progress skillGap={skillGap} />
            <GoalSkills skillGap={skillGap} />
          </div>
        ) : isLoading ? (
          <LoadingState />
        ) : (
          <LoadError title="Не вдалося завантажити прогрес" retry={retry} />
        )}
      </Panel>
      {isReady && (
        <Path
          initial={roadmap}
          goal={goal}
          skillGap={skillGap}
          attempt={activeState.data.attempt}
          onChangeGoal={onChangeGoal}
        />
      )}
    </div>
  );
}

interface PathProps {
  initial: Roadmap;
  goal: CareerGoal;
  skillGap: SkillGap;
  attempt: Attempt | null;
  onChangeGoal: () => void;
}

function Path({ initial, goal, skillGap, attempt, onChangeGoal }: PathProps) {
  const [roadmap, setRoadmap] = useState(initial);
  const [isExpanded, setIsExpanded] = useState(false);
  const isGenerated = roadmap.status !== 'NOT_GENERATED';
  const map = useRef<HTMLElement>(null);
  const isFirstRender = useRef(true);
  const check = useStartCheck(attempt !== null);

  // Кнопка формування зникає, тому фокус переводимо на готову карту.
  useEffect(() => {
    if (!isFirstRender.current && isGenerated) map.current?.focus({ preventScroll: true });
    isFirstRender.current = false;
  }, [isGenerated]);

  const firstTopic = goal.initialTopics.find(({ confirmedLevel }) => confirmedLevel === null);
  const cards = isGenerated ? plannedCards(roadmap) : topicCards(goal, skillGap);
  // Тему з блока «Поточний крок» не повторюємо. Якщо незавершена перевірка стосується
  // іншої теми, рекомендований крок лишається в карті.
  const currentKey = attempt
    ? attempt.topic.key
    : isGenerated
      ? cards[0]?.topic.key
      : roadmap.canGenerate
        ? undefined
        : firstTopic?.key;
  const others = cards.filter(({ topic }) => topic.key !== currentKey);

  return (
    <>
      <CurrentStep
        roadmap={roadmap}
        skillGap={skillGap}
        attempt={attempt}
        firstTopic={firstTopic}
        check={check}
        onGenerated={setRoadmap}
        onChangeGoal={onChangeGoal}
      />
      {others.length > 0 && (
        <section
          ref={map}
          tabIndex={-1}
          aria-labelledby="map-title"
          className="mt-2 grid gap-3 outline-none"
        >
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 id="map-title" className="text-xl font-bold tracking-tight sm:text-[23px]">
                {isGenerated ? 'Дорожня карта' : 'Теми вашої цілі'}
              </h2>
              <p className="text-sm text-muted">
                {others.length < cards.length && 'Ще '}
                {formatCount(others.length, ['тема', 'теми', 'тем'])}
              </p>
            </div>
            <p className="mt-1 text-sm text-muted">
              {isGenerated
                ? `Теми розташовано в рекомендованому порядку${attempt ? '.' : ', але почати можна з будь-якої.'}`
                : roadmap.canGenerate
                  ? 'Можна перевірити ще кілька тем: що більше оцінено, то точніша карта.'
                  : 'Щоб сформувати дорожню карту, перевірте знання хоча б з однієї початкової теми.'}
            </p>
          </div>
          <ol id="map-topics" className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {others.map((card, index) => (
              <TopicCard
                key={card.topic.key}
                {...card}
                isCollapsed={!isExpanded && index >= VISIBLE_TOPICS}
                check={check}
              />
            ))}
          </ol>
          {others.length > VISIBLE_TOPICS && (
            <Button
              variant="secondary"
              className="justify-self-center print:hidden"
              aria-expanded={isExpanded}
              aria-controls="map-topics"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? 'Згорнути' : `Показати всі теми (${others.length})`}
            </Button>
          )}
          {isGenerated && (
            <PriorityDetails
              topics={cards.map(({ topic, priority }) => ({ ...topic, priority }))}
            />
          )}
        </section>
      )}
      <CompletedTopics
        topics={skillGap.topics.filter(({ gap }) => gap === 0)}
        steps={roadmap.steps}
        // Коли інших тем немає, результат видно одразу.
        isInitiallyOpen={cards.length === 0}
        check={check}
      />
    </>
  );
}

/** Скільки тем карти видно одразу: більше відволікає від поточного кроку. */
const VISIBLE_TOPICS = 4;

type Card = Omit<TopicCardProps, 'check' | 'isCollapsed'>;

/** Незавершені кроки в порядку, який визначив сервер. */
const plannedCards = ({ steps }: Roadmap): Card[] =>
  steps
    .filter(({ status }) => status === 'PENDING')
    .map(({ topic, type, confirmedLevel, targetLevel, prerequisites, priority }) => ({
      topic,
      confirmedLevel,
      requiredLevel: targetLevel,
      action: type === 'LEARNING' ? 'learn' : 'check',
      prerequisites,
      priority,
    }));

/** Карти ще немає: початкові теми першими, решта — за пріоритетом. Матеріали поки закрито. */
function topicCards({ initialTopics }: CareerGoal, { topics }: SkillGap): Card[] {
  const initialKeys = initialTopics.map(({ key }) => key);
  const open = topics.filter(({ gap }) => gap !== 0);
  const initial = initialKeys.flatMap((key) => open.filter((topic) => topic.key === key));
  const rest = open.filter(({ key }) => !initialKeys.includes(key));
  return [...initial, ...rest].map((topic) => ({
    topic,
    confirmedLevel: topic.confirmedLevel,
    requiredLevel: topic.requiredLevel,
    priority: topic.priority,
    action: 'check',
    isInitial: initialKeys.includes(topic.key),
  }));
}

function useStartCheck(isLocked: boolean): StartCheck {
  const openDiagnostics = useOpenDiagnostics();
  const action = useAttemptAction(openDiagnostics);
  return {
    start: (topic) => void action.run('', { topic }, openDiagnostics),
    isPending: action.isPending,
    isLocked,
    noticeFor: (key) =>
      action.error?.topic === key && <AttemptError action={action} className="col-span-full" />,
  };
}

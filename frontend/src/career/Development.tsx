import { useEffect, useRef, useState, type Ref } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState } from '../components/StateBox';
import { StartIntro } from '../diagnostics/StartIntro';
import type { Attempt } from '../diagnostics/types';
import { formatDate } from '../format';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';
import { CompletedTopics } from './CompletedTopics';
import { CurrentStep } from './CurrentStep';
import { GoalSkills } from './GoalSkills';
import { Progress } from './Progress';
import { RoadmapPanel } from './RoadmapPanel';
import { SHOW_MAP, type CareerGoal, type Roadmap, type SkillGap } from './types';
import { useGenerateRoadmap } from './useGenerateRoadmap';
import { useTopicCheck } from './useTopicCheck';

interface DevelopmentProps {
  goal: CareerGoal;
  /** Сюди переходить фокус після збереження цілі. */
  headingRef: Ref<HTMLHeadingElement>;
  onChangeGoal: () => void;
}

/** Ціль із прогресом і попитом на технології, дорожня карта з наступним кроком і завершеними темами. */
export function Development(props: DevelopmentProps) {
  const [version, setVersion] = useState(0);
  return <Loader key={version} {...props} reload={() => setVersion(version + 1)} />;
}

function Loader({
  goal,
  headingRef,
  onChangeGoal,
  reload,
}: DevelopmentProps & { reload: () => void }) {
  const skillGapState = useApi<{ skillGap: SkillGap | null }>('/career/skill-gap');
  const roadmapState = useApi<{ roadmap: Roadmap | null }>('/career/roadmap');
  const activeState = useApi<{ attempt: Attempt | null }>('/diagnostics/attempts/active');
  const states = [skillGapState, roadmapState, activeState];
  const isLoading = states.some(({ status }) => status === 'loading');
  const skillGap = skillGapState.status === 'success' ? skillGapState.data.skillGap : null;
  // Сформована карта потрібна і підсумку знань, тому живе тут.
  const [generated, setGenerated] = useState<Roadmap | null>(null);
  const roadmap =
    generated ?? (roadmapState.status === 'success' ? roadmapState.data.roadmap : null);
  const isReady = !isLoading && activeState.status === 'success' && skillGap && roadmap;

  return (
    <div className="grid gap-4 sm:gap-5">
      <Panel aria-labelledby="goal-title" className="divide-y divide-line">
        <div className="grid gap-4 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
            <div className="min-w-0">
              <h2
                id="goal-title"
                ref={headingRef}
                tabIndex={-1}
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-2xl font-bold tracking-tight outline-none sm:text-[28px]"
              >
                {goal.profession.name} <Badge tone="neutral">{LEVEL_NAMES[goal.level]}</Badge>
              </h2>
              <p className="hidden text-sm text-muted print:block">
                Звіт сформовано {formatDate(new Date())}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <Button variant="secondary" onClick={onChangeGoal}>
                Змінити ціль
              </Button>
              {isReady && roadmap.status !== 'NOT_GENERATED' && (
                <Button variant="quiet" onClick={() => window.print()} className="sm:-mr-4">
                  <Icon name="printer" className="size-4" /> Звіт
                </Button>
              )}
            </div>
          </div>
          {isReady ? (
            <Progress skillGap={skillGap} roadmap={roadmap} />
          ) : isLoading ? (
            <LoadingState />
          ) : (
            <LoadError title="Не вдалося завантажити прогрес" retry={reload} />
          )}
        </div>
        {isReady && (
          <div className="px-5 py-4 sm:px-6">
            <GoalSkills skillGap={skillGap} />
          </div>
        )}
      </Panel>
      {isReady && (
        <Path
          roadmap={roadmap}
          setRoadmap={setGenerated}
          skillGap={skillGap}
          attempt={activeState.data.attempt}
          onChangeGoal={onChangeGoal}
          reload={reload}
        />
      )}
    </div>
  );
}

interface PathProps {
  roadmap: Roadmap;
  setRoadmap: (roadmap: Roadmap) => void;
  skillGap: SkillGap;
  attempt: Attempt | null;
  onChangeGoal: () => void;
  reload: () => void;
}

function Path({ roadmap, setRoadmap, skillGap, attempt, onChangeGoal, reload }: PathProps) {
  const navigate = useNavigate();
  const isGenerated = roadmap.status !== 'NOT_GENERATED';
  const map = useRef<HTMLElement>(null);
  const isFirstRender = useRef(true);
  const check = useTopicCheck(attempt !== null);

  // Кнопка формування зникає, тому фокус переводимо на готову карту.
  useEffect(() => {
    if (!isFirstRender.current && isGenerated) map.current?.focus({ preventScroll: true });
    isFirstRender.current = false;
  }, [isGenerated]);

  // Після стартової перевірки результат — карта, а вона нижче першого екрана телефона.
  const showMap = (useLocation().state as Partial<typeof SHOW_MAP> | null)?.showMap === true;
  useEffect(() => {
    if (!showMap || !map.current) return;
    map.current.scrollIntoView({ block: 'start' });
    map.current.focus({ preventScroll: true });
    // Оновлення сторінки не має прокручувати її знову.
    void navigate('/goal', { replace: true, state: null, preventScrollReset: true });
  }, [showMap, navigate]);

  // Незавершена перевірка важливіша за порядок карти, а стартова не належить жодній темі.
  const pending = roadmap.steps.filter(({ status }) => status === 'PENDING');
  const next = roadmap.startCheck?.status === 'ACTIVE' ? undefined : pending[0];
  const currentKey = attempt?.topic.key ?? next?.topic.key;
  const hasMap = isGenerated && pending.length > 0;
  const completed = skillGap.topics.filter(({ gap }) => gap === 0);
  const unassessed = skillGap.topics.filter(({ gap }) => gap === null);
  // Коли всі теми вже оцінено, питати немає про що: карту можна формувати одразу.
  const needsStart =
    !isGenerated && roadmap.startCheck === null && !attempt && unassessed.length > 0;

  const currentStep = (
    <CurrentStep
      roadmap={roadmap}
      skillGap={skillGap}
      attempt={attempt}
      check={check}
      onGenerated={setRoadmap}
      onChangeGoal={onChangeGoal}
      isRow={hasMap}
    />
  );

  return (
    <>
      {needsStart ? (
        <StartIntro
          topics={unassessed}
          onStarted={({ question }) => {
            if (question) return void navigate('/goal/start-check');
            void navigate('/goal', { replace: true, state: SHOW_MAP, preventScrollReset: true });
            reload();
          }}
          onStale={reload}
        >
          {roadmap.canGenerate && <GenerateWithoutCheck onGenerated={setRoadmap} />}
        </StartIntro>
      ) : (
        !hasMap && currentStep
      )}
      {hasMap && (
        <RoadmapPanel
          sectionRef={map}
          roadmap={roadmap}
          skillGap={skillGap}
          currentKey={currentKey}
          currentStep={currentStep}
          completed={completed}
          check={check}
        />
      )}
      {!hasMap && (
        <CompletedTopics
          topics={completed}
          steps={roadmap.steps}
          // Коли інших тем немає, результат видно одразу.
          isInitiallyOpen={completed.length === skillGap.topics.length}
          check={check}
        />
      )}
    </>
  );
}

/** Для тих, хто вже має підтверджені рівні, стартова перевірка не обов'язкова. */
function GenerateWithoutCheck({ onGenerated }: { onGenerated: (roadmap: Roadmap) => void }) {
  const { generate, isPending, error } = useGenerateRoadmap(onGenerated);
  return (
    <>
      <Button variant="quiet" disabled={isPending} onClick={() => void generate()}>
        {isPending ? 'Формуємо…' : 'Сформувати карту без перевірки'}
      </Button>
      {error && (
        <div className="w-full">
          <ErrorNotice>{error}</ErrorNotice>
        </div>
      )}
    </>
  );
}

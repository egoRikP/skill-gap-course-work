import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { GoalPanel } from '../career/GoalPanel';
import { NoGoalState } from '../career/NoGoalState';
import { PrintedPriority, PriorityDetails } from '../career/PriorityDetails';
import type { Roadmap, SkillGap, SkillGapTopic } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { NARROW_WRAP } from '../components/Layout';
import { LevelScale } from '../components/LevelScale';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { AttemptError } from '../diagnostics/AttemptError';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { formatCount } from '../format';
import { ShareBar } from '../market/ShareBar';
import { useApi } from '../useApi';

export function SkillGapPage() {
  const [version, setVersion] = useState(0);
  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10 print:py-0`}>
      <title>Мої прогалини — Skill-Gap</title>
      <PageHeading
        title="Мої прогалини"
        intro="Порівняння підтверджених знань із вимогами вашої цілі."
      />
      <Loader key={version} retry={() => setVersion(version + 1)} />
    </div>
  );
}

function Loader({ retry }: { retry: () => void }) {
  const state = useApi<{ skillGap: SkillGap | null }>('/career/skill-gap');
  const roadmap = useApi<{ roadmap: Roadmap | null }>('/career/roadmap');

  if (state.status === 'error' || roadmap.status === 'error') {
    return (
      <Panel>
        <LoadError title="Не вдалося завантажити аналіз" retry={retry} />
      </Panel>
    );
  }
  if (state.status === 'loading' || roadmap.status === 'loading') return <LoadingState />;
  const { skillGap } = state.data;
  if (!skillGap) return <NoGoalState message="Прогалини рахуються відносно професії та рівня." />;
  // Матеріали доступні лише для тем сформованої Roadmap.
  const hasRoadmap =
    roadmap.data.roadmap !== null && roadmap.data.roadmap.status !== 'NOT_GENERATED';
  return <Report skillGap={skillGap} hasRoadmap={hasRoadmap} />;
}

function Report({ skillGap, hasRoadmap }: { skillGap: SkillGap; hasRoadmap: boolean }) {
  const navigate = useNavigate();
  const openDiagnostics = () => void navigate('/goal/diagnostics');
  const action = useAttemptAction(openDiagnostics);
  const { coverage, confirmedMatch, topics } = skillGap;
  const gaps = topics.filter(({ gap }) => gap !== null && gap > 0);
  const unknown = topics.filter(({ gap }) => gap === null);
  const satisfied = topics.filter(({ gap }) => gap === 0);
  const hasAssessments = unknown.length < topics.length;

  return (
    <div className="grid gap-4">
      <GoalPanel goal={skillGap}>
        {hasAssessments && (
          <Button variant="secondary" onClick={() => window.print()}>
            Друк
          </Button>
        )}
      </GoalPanel>

      {!hasAssessments && (
        <Panel>
          <StateBox
            heading="h2"
            icon="compare"
            title="Прогалини ще невідомі"
            message="Жодної теми не оцінено. Пройдіть діагностику хоча б однієї теми, щоб побачити перші результати."
            action={<ButtonLink to="/goal/diagnostics">До діагностики</ButtonLink>}
          />
        </Panel>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Metric title="Підтверджена відповідність цілі" share={confirmedMatch}>
          Частка вимог, уже підтверджена діагностикою. Неоцінені теми її не збільшують, тому це не
          відсоток усіх ваших знань.
        </Metric>
        <Metric title="Покриття діагностики" share={coverage}>
          Оцінено {topics.length - unknown.length} з{' '}
          {formatCount(topics.length, ['теми', 'тем', 'тем'])}. Частка враховує вагу навичок.
        </Metric>
      </div>

      <TopicGroup
        title="Прогалини"
        count={gaps.length}
        note="Спершу найважливіші теми."
        details={
          <PriorityDetails topics={gaps}>
            Пріоритет враховує вагу навички та розмір прогалини.
          </PriorityDetails>
        }
      >
        {gaps.map((topic) => (
          <TopicRow key={topic.key} topic={topic}>
            <p className="text-sm font-semibold">
              Бракує {formatCount(topic.gap!, ['рівень', 'рівні', 'рівнів'])}
            </p>
            <PrintedPriority priority={topic.priority} />
            {hasRoadmap && (
              <ButtonLink
                to={`/goal/topics/${topic.key}`}
                variant="secondary"
                className="mt-2 w-full print:hidden"
                aria-label={`Вивчати: ${topic.name}`}
              >
                Вивчати
              </ButtonLink>
            )}
          </TopicRow>
        ))}
      </TopicGroup>
      {gaps.length > 0 && !hasRoadmap && (
        <Panel
          aria-labelledby="no-roadmap-title"
          className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6 print:hidden"
        >
          <div>
            <h2 id="no-roadmap-title" className="text-lg font-bold tracking-tight">
              Roadmap ще не сформовано
            </h2>
            <p className="mt-1 text-sm text-muted">
              Вона впорядкує прогалини й відкриє навчальні матеріали.
            </p>
          </div>
          <ButtonLink to="/goal/roadmap">До Roadmap</ButtonLink>
        </Panel>
      )}
      <TopicGroup
        title="Ще не оцінені"
        count={unknown.length}
        note="Рівень і прогалина невідомі."
        details={
          <PriorityDetails topics={unknown}>
            Пріоритет діагностики дорівнює вазі навички.
          </PriorityDetails>
        }
      >
        {unknown.map((topic) => (
          <TopicRow
            key={topic.key}
            topic={topic}
            notice={
              action.error?.topic === topic.key && (
                <AttemptError action={action} className="sm:col-span-full" />
              )
            }
          >
            <PrintedPriority priority={topic.priority} />
            <Button
              variant="secondary"
              className="w-full print:hidden"
              aria-label={`Пройти діагностику: ${topic.name}`}
              disabled={action.isPending}
              onClick={() => void action.run('', { topic: topic.key }, openDiagnostics)}
            >
              Пройти діагностику
            </Button>
          </TopicRow>
        ))}
      </TopicGroup>
      <TopicGroup title="Вимогу виконано" count={satisfied.length}>
        {satisfied.map((topic) => (
          <TopicRow key={topic.key} topic={topic} />
        ))}
      </TopicGroup>
    </div>
  );
}

function Metric({ title, share, children }: { title: string; share: number; children: ReactNode }) {
  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="mb-2 font-semibold">{title}</h2>
      <ShareBar share={share} />
      <p className="mt-2 text-sm text-muted">{children}</p>
    </Panel>
  );
}

interface TopicGroupProps {
  title: string;
  count: number;
  note?: string;
  details?: ReactNode;
  children: ReactNode;
}

function TopicGroup({ title, count, note, details, children }: TopicGroupProps) {
  if (count === 0) return null;
  return (
    <Panel className="overflow-hidden">
      <div className="break-after-avoid px-5 py-4 sm:px-6">
        <h2 className="text-lg font-bold tracking-tight">
          {title} <span className="font-normal text-muted">({count})</span>
        </h2>
        {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      </div>
      <ol className="divide-y divide-line border-t border-line">{children}</ol>
      {details}
    </Panel>
  );
}

interface TopicRowProps {
  topic: SkillGapTopic;
  notice?: ReactNode;
  children?: ReactNode;
}

function TopicRow({ topic, notice, children }: TopicRowProps) {
  const { name, skill, requiredLevel, confirmedLevel } = topic;
  return (
    <li className="grid break-inside-avoid gap-3 px-5 py-4 sm:grid-cols-[1fr_170px_180px] sm:items-center sm:gap-5 sm:px-6">
      <div className="min-w-0">
        <p className="font-semibold break-words">{name}</p>
        <p className="text-sm text-muted">
          {skill}
          {confirmedLevel === null && ` · потрібен рівень ${requiredLevel}`}
        </p>
      </div>
      <LevelScale current={confirmedLevel} required={requiredLevel} />
      {children && <div>{children}</div>}
      {notice}
    </li>
  );
}

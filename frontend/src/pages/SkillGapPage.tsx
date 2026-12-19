import type { ReactNode } from 'react';
import { NoGoalState } from '../career/NoGoalState';
import type { SkillGap, SkillGapTopic } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { WRAP } from '../components/Layout';
import { LevelScale } from '../components/LevelScale';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadingState, StateBox } from '../components/StateBox';
import { formatCount, formatDate, formatNumber } from '../format';
import { ShareBar } from '../market/ShareBar';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';

export function SkillGapPage() {
  return (
    <div className={`${WRAP} py-7 sm:py-10 print:py-0`}>
      <title>Мій Skill-Gap — Skill-Gap</title>
      <PageHeading
        title="Мій Skill-Gap"
        intro="Порівняння підтверджених знань із вимогами вашої цілі."
      />
      <Loader />
    </div>
  );
}

function Loader() {
  const state = useApi<{ skillGap: SkillGap | null }>('/career/skill-gap');

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return (
      <Panel>
        <StateBox
          role="alert"
          heading="h2"
          icon="alert"
          title="Не вдалося завантажити аналіз"
          message="Перевірте підключення та повторіть спробу."
          action={
            <Button variant="secondary" onClick={state.retry}>
              Спробувати ще раз
            </Button>
          }
        />
      </Panel>
    );
  }
  const { skillGap } = state.data;
  if (!skillGap) return <NoGoalState message="Прогалини рахуються відносно професії та рівня." />;
  return <Report skillGap={skillGap} />;
}

function Report({ skillGap }: { skillGap: SkillGap }) {
  const { profession, level, coverage, confirmedMatch, topics } = skillGap;
  const gaps = topics.filter(({ gap }) => gap !== null && gap > 0);
  const unknown = topics.filter(({ gap }) => gap === null);
  const satisfied = topics.filter(({ gap }) => gap === 0);
  const hasAssessments = unknown.length < topics.length;

  return (
    <div className="grid max-w-3xl gap-4">
      <Panel
        aria-labelledby="goal-title"
        className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div>
          <p className="text-sm text-muted">Ціль</p>
          <h2 id="goal-title" className="mt-0.5 text-xl font-bold tracking-tight sm:text-[23px]">
            {profession.name} · {LEVEL_NAMES[level]}
          </h2>
          <p className="mt-1 hidden text-sm text-muted print:block">
            Звіт сформовано {formatDate(new Date())}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 print:hidden">
          <ButtonLink to="/goal/diagnostics" variant={hasAssessments ? 'secondary' : 'primary'}>
            До діагностики
          </ButtonLink>
          {hasAssessments && (
            <Button variant="secondary" onClick={() => window.print()}>
              Друк
            </Button>
          )}
        </div>
      </Panel>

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

      {!hasAssessments && (
        <Panel>
          <StateBox
            heading="h2"
            icon="compare"
            title="Прогалини ще невідомі"
            message="Жодної теми не оцінено. Пройдіть діагностику хоча б однієї теми, щоб побачити перші результати."
          />
        </Panel>
      )}
      <TopicGroup
        title="Прогалини"
        note="Спершу теми з найвищим пріоритетом: він враховує вагу навички та розмір прогалини."
        topics={gaps}
      />
      <TopicGroup
        title="Ще не оцінені"
        note="Рівень і прогалина невідомі. Пріоритет діагностики дорівнює вазі навички."
        topics={unknown}
      />
      <TopicGroup title="Вимогу виконано" topics={satisfied} />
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

function TopicGroup({
  title,
  note,
  topics,
}: {
  title: string;
  note?: string;
  topics: SkillGapTopic[];
}) {
  if (topics.length === 0) return null;
  return (
    <Panel className="overflow-hidden">
      <div className="break-after-avoid px-5 py-4 sm:px-6">
        <h2 className="text-lg font-bold tracking-tight">
          {title} <span className="font-normal text-muted">({topics.length})</span>
        </h2>
        {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      </div>
      <ol className="divide-y divide-line border-t border-line">
        {topics.map((topic) => (
          <TopicRow key={topic.key} topic={topic} />
        ))}
      </ol>
    </Panel>
  );
}

function TopicRow({ topic }: { topic: SkillGapTopic }) {
  const { name, skill, requiredLevel, confirmedLevel, gap, priority } = topic;
  return (
    <li className="grid break-inside-avoid gap-3 px-5 py-4 sm:grid-cols-[1fr_180px_150px] sm:items-center sm:gap-5 sm:px-6">
      <div className="min-w-0">
        <p className="font-semibold break-words">{name}</p>
        <p className="text-sm text-muted">
          {skill}
          {confirmedLevel === null && ` · потрібен рівень ${requiredLevel}`}
        </p>
      </div>
      <LevelScale current={confirmedLevel} required={requiredLevel} />
      {gap !== 0 && (
        <div className="text-sm">
          {gap !== null && (
            <p className="font-semibold">
              Бракує {formatCount(gap, ['рівень', 'рівні', 'рівнів'])}
            </p>
          )}
          <p className="text-muted">Пріоритет {formatNumber(Math.round(priority * 100) / 100)}</p>
        </div>
      )}
    </li>
  );
}

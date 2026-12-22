import type { Ref } from 'react';
import { ButtonLink } from '../components/Button';
import { Disclosure } from '../components/Disclosure';
import { Panel } from '../components/Panel';
import { formatCount } from '../format';
import { PriorityDetails } from './PriorityDetails';
import { isPostponed } from './step';
import { TopicRow } from './TopicRow';
import type { Roadmap, RoadmapStep, SkillGap } from './types';
import type { TopicCheck } from './useTopicCheck';

interface RoadmapPanelProps {
  roadmap: Roadmap;
  skillGap: SkillGap;
  /** Тема блока «Наступний крок»: у переліку її лише виділяємо. */
  currentKey: string | undefined;
  check: TopicCheck;
  /** Сюди переходить фокус після формування карти. */
  sectionRef: Ref<HTMLElement>;
}

/** Незавершені теми в порядку сервера; ті, які, схоже, вже знають, — окремо й згорнуто. */
export function RoadmapPanel({
  roadmap,
  skillGap,
  currentKey,
  check,
  sectionRef,
}: RoadmapPanelProps) {
  const pending = roadmap.steps.filter(({ status }) => status === 'PENDING');
  if (pending.length === 0) return null;
  const main = pending.filter((step) => !isPostponed(step));
  const known = pending.filter(({ signal }) => signal === 'GOOD');
  const deferred = pending.filter(({ signal }) => signal === 'DEFERRED');
  const unknown = pending.filter(({ confirmedLevel }) => confirmedLevel === null).length;

  const row = (step: RoadmapStep, number?: number) => (
    <TopicRow
      key={step.topic.key}
      step={step}
      number={number}
      isCurrent={step.topic.key === currentKey}
      potential={skillGap.topics.find(({ key }) => key === step.topic.key)?.potential}
      check={check}
    />
  );
  return (
    <Panel
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="map-title"
      className="overflow-hidden outline-none"
    >
      <div className="px-5 pt-5 pb-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="map-title" className="text-xl font-bold tracking-tight sm:text-[23px]">
            Дорожня карта
          </h2>
          <p className="text-sm text-muted">
            {formatCount(pending.length, ['тема', 'теми', 'тем'])}
          </p>
        </div>
        <p className="mt-1 text-sm text-muted">
          {main.length > 0
            ? 'Порядок рекомендований, почати можна з будь-якої теми.'
            : 'Залишилося підтвердити теми, які ви, схоже, вже знаєте.'}
        </p>
        {roadmap.startCheck === null && unknown > 2 && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm print:hidden">
            Не хочете перевіряти кожну тему окремо?
            <ButtonLink to="/goal/start-check" variant="quiet" className="-ml-4 text-primary">
              Стартова перевірка
            </ButtonLink>
          </p>
        )}
      </div>
      {main.length > 0 && (
        <ol className="divide-y divide-line border-t border-line">
          {main.map((step, index) => row(step, index + 1))}
        </ol>
      )}
      {known.length > 0 && (
        <Disclosure
          title={`Підтвердити за потреби (${known.length})`}
          isInitiallyOpen={main.length === 0}
          className="border-t border-line"
        >
          <p className="px-5 pb-3 text-sm text-muted sm:px-6">
            На стартові питання ви відповіли правильно. Повна перевірка підтвердить рівень.
          </p>
          <ul className="divide-y divide-line border-t border-line">{known.map((s) => row(s))}</ul>
        </Disclosure>
      )}
      {deferred.length > 0 && (
        <Disclosure
          title={`Перевірку відкладено (${deferred.length})`}
          isInitiallyOpen={main.length === 0}
          className="border-t border-line"
        >
          <p className="px-5 pb-3 text-sm text-muted sm:px-6">
            Питань із цих тем не було: ви впоралися з темою, яка на них спирається.
          </p>
          <ul className="divide-y divide-line border-t border-line">
            {deferred.map((s) => row(s))}
          </ul>
        </Disclosure>
      )}
      <div className="border-t border-line px-5 py-1 has-[details[open]]:pb-4 sm:px-6 print:hidden">
        <PriorityDetails topics={main.map(({ topic, priority }) => ({ ...topic, priority }))} />
      </div>
    </Panel>
  );
}

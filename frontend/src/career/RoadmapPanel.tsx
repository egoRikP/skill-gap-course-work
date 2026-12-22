import { useState, type ReactNode, type Ref } from 'react';
import { ButtonLink } from '../components/Button';
import { Panel } from '../components/Panel';
import { Tabs } from '../components/Tabs';
import { formatCount } from '../format';
import { CompletedList } from './CompletedTopics';
import { PriorityDetails } from './PriorityDetails';
import { isPostponed } from './step';
import { TopicRow } from './TopicRow';
import type { Roadmap, RoadmapStep, SkillGap, SkillGapTopic } from './types';
import type { TopicCheck } from './useTopicCheck';

type Group = 'plan' | 'known' | 'deferred' | 'done';

interface RoadmapPanelProps {
  roadmap: Roadmap;
  skillGap: SkillGap;
  /** Тема наступного кроку: її показує перший рядок, тож у переліку не повторюємо. */
  currentKey: string | undefined;
  /** Виділений перший рядок. */
  currentStep: ReactNode;
  completed: SkillGapTopic[];
  check: TopicCheck;
  /** Сюди переходить фокус після формування карти. */
  sectionRef: Ref<HTMLElement>;
}

/** Наступний крок і теми плану в порядку сервера; відомі, відкладені й завершені — в інших вкладках. */
export function RoadmapPanel({
  roadmap,
  skillGap,
  currentKey,
  currentStep,
  completed,
  check,
  sectionRef,
}: RoadmapPanelProps) {
  const [selected, setSelected] = useState<Group>('plan');
  const pending = roadmap.steps.filter(({ status }) => status === 'PENDING');
  if (pending.length === 0) return null;
  const main = pending.filter((step) => !isPostponed(step));
  const others = pending.filter(({ topic }) => topic.key !== currentKey);
  const known = others.filter(({ signal }) => signal === 'GOOD');
  const deferred = others.filter(({ signal }) => signal === 'DEFERRED');
  const unknown = pending.filter(({ confirmedLevel }) => confirmedLevel === null).length;

  const tabs = [
    { key: 'plan', label: 'У плані', count: pending.length - known.length - deferred.length },
    { key: 'known', label: 'Підтвердити за потреби', count: known.length },
    { key: 'deferred', label: 'Відкладено', count: deferred.length },
    { key: 'done', label: 'Завершені', count: completed.length },
  ] satisfies { key: Group; label: string; count: number }[];
  const visibleTabs = tabs.filter(({ key, count }) => key === 'plan' || count > 0);
  // Вкладка може спорожніти після оновлення даних.
  const group = visibleTabs.some(({ key }) => key === selected) ? selected : 'plan';

  const row = (step: RoadmapStep, number?: number) => (
    <TopicRow
      key={step.topic.key}
      step={step}
      number={number}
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
            {formatCount(pending.length + completed.length, ['тема', 'теми', 'тем'])}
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
      {visibleTabs.length > 1 && (
        <div className="px-4 pb-2 sm:px-5 print:hidden">
          <Tabs
            id="map"
            label="Теми дорожньої карти"
            tabs={visibleTabs}
            value={group}
            onChange={setSelected}
            variant="pill"
          />
        </div>
      )}
      <div
        {...(visibleTabs.length > 1 && {
          id: 'map-panel',
          role: 'tabpanel',
          'aria-labelledby': `map-${group}`,
        })}
      >
        <div className={group === 'plan' ? '' : 'hidden print:block'}>
          <ol className="divide-y divide-line border-t border-line">
            <li aria-current="step">{currentStep}</li>
            {/* Номер — місце в порядку карти, тож після наступного кроку йде 2. */}
            {main.map((step, index) => step.topic.key !== currentKey && row(step, index + 1))}
          </ol>
          <div className="border-t border-line px-5 py-1 has-[details[open]]:pb-4 sm:px-6 print:hidden">
            <PriorityDetails topics={main.map(({ topic, priority }) => ({ ...topic, priority }))} />
          </div>
        </div>
        {known.length > 0 && (
          <TopicGroup
            title="Підтвердити за потреби"
            note="На стартові питання ви відповіли правильно. Повна перевірка підтвердить рівень."
            isSelected={group === 'known'}
          >
            <ul className="divide-y divide-line">{known.map((step) => row(step))}</ul>
          </TopicGroup>
        )}
        {deferred.length > 0 && (
          <TopicGroup
            title="Перевірку відкладено"
            note="Питань із цих тем не було: ви впоралися з темою, яка на них спирається."
            isSelected={group === 'deferred'}
          >
            <ul className="divide-y divide-line">{deferred.map((step) => row(step))}</ul>
          </TopicGroup>
        )}
        {completed.length > 0 && (
          <TopicGroup title="Завершені теми" isSelected={group === 'done'}>
            <CompletedList topics={completed} steps={roadmap.steps} check={check} />
          </TopicGroup>
        )}
      </div>
    </Panel>
  );
}

interface TopicGroupProps {
  title: string;
  note?: string;
  isSelected: boolean;
  children: ReactNode;
}

/** Вміст вкладки; у друкованому звіті видно всі групи, тож їм потрібні заголовки. */
function TopicGroup({ title, note, isSelected, children }: TopicGroupProps) {
  return (
    <section
      aria-label={title}
      className={`border-t border-line ${isSelected ? '' : 'hidden print:block'}`}
    >
      <h3 className="hidden px-6 pt-3 font-semibold print:block">{title}</h3>
      {note && <p className="border-b border-line px-5 py-3 text-sm text-muted sm:px-6">{note}</p>}
      {children}
    </section>
  );
}

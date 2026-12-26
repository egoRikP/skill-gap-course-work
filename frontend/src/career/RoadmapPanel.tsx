import { useState, type ReactNode, type Ref } from 'react';
import { ButtonLink } from '../components/Button';
import { Panel } from '../components/Panel';
import { Tabs } from '../components/Tabs';
import { CompletedList } from './CompletedTopics';
import { PriorityDetails } from './PriorityDetails';
import { isPostponed } from './step';
import { TopicRow } from './TopicRow';
import type { Roadmap, RoadmapStep, SkillGap, SkillGapTopic } from './types';
import type { TopicCheck } from './useTopicCheck';

type Group = 'todo' | 'likely' | 'known';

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

/** Наступний крок і теми, які треба опрацювати, в порядку сервера; відомі — в інших вкладках. */
export function RoadmapPanel({
  roadmap,
  skillGap,
  currentKey,
  currentStep,
  completed,
  check,
  sectionRef,
}: RoadmapPanelProps) {
  const [selected, setSelected] = useState<Group>('todo');
  const pending = roadmap.steps.filter(({ status }) => status === 'PENDING');
  if (pending.length === 0) return null;
  const main = pending.filter((step) => !isPostponed(step));
  const likely = pending.filter(isPostponed);
  const unknown = pending.filter(({ confirmedLevel }) => confirmedLevel === null).length;

  // Назви й числа ті самі, що в підсумку «Мої знання».
  const tabs = (
    [
      { key: 'todo', label: 'Опрацювати', count: main.length },
      { key: 'likely', label: 'Схоже, знаю', count: likely.length },
      { key: 'known', label: 'Знаю', count: completed.length },
    ] satisfies { key: Group; label: string; count: number }[]
  ).filter(({ count }) => count > 0);
  // Наступний крок — на початку першої вкладки; обрана вкладка може спорожніти.
  const first = tabs[0]!.key;
  const group = tabs.some(({ key }) => key === selected) ? selected : first;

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
      className="scroll-mt-20 overflow-hidden outline-none"
    >
      <div className="px-5 pt-5 pb-4 sm:px-6">
        <h2 id="map-title" className="text-xl font-bold tracking-tight sm:text-[23px]">
          Дорожня карта
        </h2>
        {roadmap.startCheck?.status === 'COMPLETED' &&
          skillGap.topics.every(({ gap }) => gap === null) && (
            <p className="mt-1 text-sm text-muted">
              Це попередня оцінка. Рівень підтверджує перевірка теми.
            </p>
          )}
        {roadmap.startCheck === null && unknown > 2 && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm print:hidden">
            Не хочете перевіряти кожну тему окремо?
            <ButtonLink to="/goal/start-check" variant="quiet" className="-ml-4 text-primary">
              Стартова перевірка
            </ButtonLink>
          </p>
        )}
      </div>
      {tabs.length > 1 && (
        <div className="px-4 pb-2 sm:px-5 print:hidden">
          <Tabs
            id="map"
            label="Теми дорожньої карти"
            tabs={tabs}
            value={group}
            onChange={setSelected}
            variant="pill"
          />
        </div>
      )}
      <div
        {...(tabs.length > 1 && {
          id: 'map-panel',
          role: 'tabpanel',
          'aria-labelledby': `map-${group}`,
        })}
      >
        {main.length > 0 && (
          <div className={group === 'todo' ? '' : 'hidden print:block'}>
            <ol className="divide-y divide-line border-t border-line">
              <li aria-current="step">{currentStep}</li>
              {/* Номер — місце в порядку карти, тож після наступного кроку йде 2. */}
              {main.map((step, index) => step.topic.key !== currentKey && row(step, index + 1))}
            </ol>
            <div className="border-t border-line px-5 py-1 has-[details[open]]:pb-4 sm:px-6 print:hidden">
              <PriorityDetails
                topics={main.map(({ topic, priority }) => ({ ...topic, priority }))}
              />
            </div>
          </div>
        )}
        {likely.length > 0 && (
          <TopicGroup
            title="Схоже, знаю"
            note="Так показала стартова перевірка. Підтвердити рівень можна будь-коли, це підвищить відповідність цілі."
            isSelected={group === 'likely'}
          >
            <ul className="divide-y divide-line">
              {first === 'likely' && <li aria-current="step">{currentStep}</li>}
              {likely.map(
                (step) => !(first === 'likely' && step.topic.key === currentKey) && row(step),
              )}
            </ul>
          </TopicGroup>
        )}
        {completed.length > 0 && (
          <TopicGroup title="Знаю" isSelected={group === 'known'}>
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

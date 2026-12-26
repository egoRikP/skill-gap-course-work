import { useState, type ReactNode, type Ref } from 'react';
import { ButtonLink } from '../components/Button';
import { formatCount } from '../format';
import { Panel } from '../components/Panel';
import { Tabs } from '../components/Tabs';
import { CompletedList } from './CompletedTopics';
import { PriorityDetails } from './PriorityDetails';
import { isPostponed } from './step';
import { TopicRow } from './TopicRow';
import type { Roadmap, SkillGap, SkillGapTopic } from './types';
import type { TopicCheck } from './useTopicCheck';

type Group = 'todo' | 'likely' | 'known';

/** Скільки тем після наступного кроку видно на телефоні до розгортання. */
const VISIBLE_COUNT = 4;

interface RoadmapPanelProps {
  roadmap: Roadmap;
  skillGap: SkillGap;
  /** Тема наступного кроку: її показує перший рядок, тож у переліку не повторюємо. */
  currentKey: string | undefined;
  /** Виділена перша картка. */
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
  const [isExpanded, setIsExpanded] = useState(false);
  const pending = roadmap.steps.filter(({ status }) => status === 'PENDING');
  if (pending.length === 0) return null;
  const main = pending.filter((step) => !isPostponed(step));
  const likely = pending.filter(isPostponed);
  const unknown = pending.filter(({ confirmedLevel }) => confirmedLevel === null).length;

  const tabs = (
    [
      { key: 'todo', label: 'Опрацювати', count: main.length },
      { key: 'likely', label: 'Схоже, знаю', count: likely.length },
      { key: 'known', label: 'Підтверджено', count: completed.length },
    ] satisfies { key: Group; label: string; count: number }[]
  ).filter(({ count }) => count > 0);
  // Наступний крок — на початку першої вкладки; обрана вкладка може спорожніти.
  const first = tabs[0]!.key;
  const group = tabs.some(({ key }) => key === selected) ? selected : first;

  // Номер — місце в порядку карти. Наступний крок стоїть першим, навіть якщо тему обрав користувач.
  const numbered = main.map((step, index) => ({ step, number: index + 1 }));
  const currentNumber = numbered.find(({ step }) => step.topic.key === currentKey)?.number;
  const others = numbered.filter(({ step }) => step.topic.key !== currentKey);
  // Заради однієї теми кнопка не потрібна.
  const canExpand = others.length > VISIBLE_COUNT + 1;
  return (
    <Panel
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="map-title"
      className="scroll-mt-20 overflow-hidden outline-none"
    >
      <div className="px-5 pt-5 pb-4 sm:px-6">
        <h2 id="map-title" className="text-xl font-bold tracking-tight sm:text-[23px]">
          Персональна дорожня карта
        </h2>
        {main.length > 0 && (
          <p className="hidden text-sm text-muted print:block">
            Пріоритет — від 0 до 1: що більше число, то важливіша тема.
          </p>
        )}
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
            <ol className="px-4 pt-1 sm:px-6">
              <TimelineItem number={currentNumber} isCurrent>
                {currentStep}
              </TimelineItem>
              {others.map(({ step, number }, index) => (
                <TimelineItem
                  key={step.topic.key}
                  number={number}
                  isCollapsed={canExpand && !isExpanded && index >= VISIBLE_COUNT}
                  isLast={index === others.length - 1}
                >
                  <TopicRow step={step} check={check} />
                </TimelineItem>
              ))}
              {canExpand && (
                <TimelineItem
                  number={isExpanded ? undefined : others[VISIBLE_COUNT]!.number}
                  isPhoneOnly
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="min-h-11 w-full rounded-panel bg-canvas px-4 py-2 text-sm font-semibold text-muted-strong hover:bg-tint hover:text-primary"
                  >
                    {isExpanded
                      ? 'Згорнути'
                      : `Показати ще ${formatCount(others.length - VISIBLE_COUNT, ['тему', 'теми', 'тем'])}`}
                  </button>
                </TimelineItem>
              )}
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
            <ul className="grid gap-2 p-4 sm:px-6">
              {first === 'likely' && <li aria-current="step">{currentStep}</li>}
              {likely
                .filter(({ topic }) => !(first === 'likely' && topic.key === currentKey))
                .map((step) => (
                  <li key={step.topic.key}>
                    <TopicRow step={step} check={check} />
                  </li>
                ))}
            </ul>
          </TopicGroup>
        )}
        {completed.length > 0 && (
          <TopicGroup title="Підтверджено" isSelected={group === 'known'}>
            <CompletedList topics={completed} steps={roadmap.steps} check={check} />
          </TopicGroup>
        )}
      </div>
    </Panel>
  );
}

interface TimelineItemProps {
  /** Немає — теми кроку немає серед пронумерованих. */
  number?: number;
  isCurrent?: boolean;
  /** Остання тема; після неї на телефоні ще може бути кнопка розгортання. */
  isLast?: boolean;
  /** Згорнуто лише на телефоні. */
  isCollapsed?: boolean;
  isPhoneOnly?: boolean;
  children: ReactNode;
}

/** Крок карти: ліворуч номер і лінія до наступного, праворуч картка. */
function TimelineItem({
  number,
  isCurrent = false,
  isLast = false,
  isCollapsed = false,
  isPhoneOnly = false,
  children,
}: TimelineItemProps) {
  return (
    <li
      aria-current={isCurrent ? 'step' : undefined}
      className={`group/item grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 sm:gap-x-4 ${
        isCollapsed ? 'hidden sm:grid print:grid' : 'grid'
      } ${isPhoneOnly ? 'sm:hidden print:hidden' : ''}`}
    >
      <div className="flex flex-col items-center gap-1 pt-2.5 text-sm font-semibold text-muted-strong tabular-nums">
        {number}
        <span
          aria-hidden="true"
          className={`-mb-1.5 w-px flex-1 bg-line group-last/item:hidden ${
            isLast ? 'sm:hidden print:hidden' : ''
          }`}
        />
      </div>
      <div className="min-w-0 pb-2">{children}</div>
    </li>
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

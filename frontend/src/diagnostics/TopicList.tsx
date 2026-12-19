import { useEffect, useRef, type ReactNode } from 'react';
import type { InitialTopic } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { LevelScale } from '../components/LevelScale';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import type { Attempt } from './types';
import { useAttemptAction } from './useAttemptAction';

interface TopicListProps {
  topics: InitialTopic[];
  onStart: (attempt: Attempt) => void;
  onStale: () => void;
  /** Користувач повернувся зі спроби: переводимо фокус на перелік. */
  focusOnMount: boolean;
}

export function TopicList({ topics, onStart, onStale, focusOnMount }: TopicListProps) {
  const { run, isPending, error } = useAttemptAction(onStale);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnMount) heading.current?.focus();
  }, [focusOnMount]);

  const unknown = topics.filter(({ confirmedLevel }) => confirmedLevel === null);
  const assessed = topics.filter(({ confirmedLevel }) => confirmedLevel !== null);
  const start = (topic: InitialTopic) => void run('', { topic: topic.key }, onStart);

  return (
    <div className="grid max-w-3xl gap-4">
      <Panel aria-labelledby="progress-title" className="p-5 sm:p-6">
        <h2
          id="progress-title"
          ref={heading}
          tabIndex={-1}
          className="text-xl font-bold tracking-tight outline-none"
        >
          Оцінено {assessed.length} з {topics.length}
        </h2>
        <p className="mt-1 text-muted">
          {unknown.length === 0
            ? 'Усі початкові теми оцінено. Проходити їх ще раз не обов’язково.'
            : assessed.length === 0
              ? 'Щоб сформувати Roadmap, достатньо оцінити хоча б одну тему.'
              : 'Для Roadmap цього вже достатньо. Що більше тем оцінено, то точнішим буде план.'}
        </p>
        {assessed.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2.5">
            <ButtonLink to="/goal/roadmap" variant={unknown.length === 0 ? 'primary' : 'secondary'}>
              Перейти до Roadmap
            </ButtonLink>
            <ButtonLink to="/goal/skill-gap" variant="secondary">
              Переглянути Skill-Gap
            </ButtonLink>
          </div>
        )}
      </Panel>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      {unknown.length > 0 && (
        <TopicGroup title="Ще не оцінені">
          {unknown.map((topic, index) => (
            <TopicRow key={topic.key} topic={topic}>
              <Button
                variant={index === 0 ? 'primary' : 'secondary'}
                aria-label={`Почати: ${topic.name}`}
                disabled={isPending}
                onClick={() => start(topic)}
              >
                Почати
              </Button>
            </TopicRow>
          ))}
        </TopicGroup>
      )}
      {assessed.length > 0 && (
        <TopicGroup title="Оцінені">
          {assessed.map((topic) => (
            <TopicRow key={topic.key} topic={topic}>
              <Button
                variant="secondary"
                aria-label={`Пройти ще раз: ${topic.name}`}
                disabled={isPending}
                onClick={() => start(topic)}
              >
                Пройти ще раз
              </Button>
            </TopicRow>
          ))}
        </TopicGroup>
      )}
    </div>
  );
}

function TopicGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel className="overflow-hidden">
      <h2 className="px-5 py-4 text-lg font-bold tracking-tight sm:px-6">{title}</h2>
      <ul className="divide-y divide-line border-t border-line">{children}</ul>
    </Panel>
  );
}

function TopicRow({ topic, children }: { topic: InitialTopic; children: ReactNode }) {
  return (
    <li className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_180px_140px] sm:items-center sm:gap-5 sm:px-6">
      <div className="min-w-0">
        <p className="font-semibold break-words">{topic.name}</p>
        <p className="text-sm text-muted">
          {topic.skill}
          {topic.confirmedLevel === null && ` · потрібен рівень ${topic.requiredLevel}`}
        </p>
      </div>
      <LevelScale current={topic.confirmedLevel} required={topic.requiredLevel} />
      <div className="grid">{children}</div>
    </li>
  );
}

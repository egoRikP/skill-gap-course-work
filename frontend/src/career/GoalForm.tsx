import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, send } from '../api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { Select } from '../components/Select';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { formatCount } from '../format';
import { LEVEL_NAMES, type Level } from '../market/types';
import { useApi } from '../useApi';
import { GoalChangeWarning } from './GoalChangeWarning';
import { PreviousGoals } from './PreviousGoals';
import { isSameProfile, type CareerGoal, type CareerProfile, type ProfileRef } from './types';

/** Вимоги тем за шкалою питань: Trainee — переважно рівні 1–2, Junior — 2–3. */
const LEVEL_HINTS: Record<Level, string> = {
  TRAINEE: 'Основи: розуміти базові поняття й застосовувати прості правила.',
  JUNIOR: 'Глибші знання: поєднувати кілька правил у типових завданнях.',
};

interface GoalFormProps {
  current: CareerGoal | null;
  onSaved: (goal: CareerGoal) => void;
  onCancel: () => void;
}

/** Завантажує опубліковані профілі та дає обрати один із них. */
export function GoalForm(props: GoalFormProps) {
  const state = useApi<{ profiles: CareerProfile[] }>('/career/profiles');

  if (state.status === 'loading') {
    return (
      <Panel>
        <LoadingState />
      </Panel>
    );
  }
  if (state.status === 'error') {
    return (
      <Panel>
        <LoadError title="Не вдалося завантажити професії" retry={state.retry} />
      </Panel>
    );
  }
  const { profiles } = state.data;
  if (profiles.length === 0) {
    return (
      <Panel>
        <StateBox
          heading="h2"
          icon="inbox"
          title="Доступних професій ще немає"
          message="Вимоги й питання для професій ще готуються. Завітайте пізніше."
        />
      </Panel>
    );
  }
  return <ProfilePicker profiles={profiles} {...props} />;
}

function ProfilePicker({
  profiles,
  current,
  onSaved,
  onCancel,
}: GoalFormProps & { profiles: CareerProfile[] }) {
  const [selected, setSelected] = useState(
    () => profiles.find((profile) => isSameProfile(profile, current)) ?? profiles[0]!,
  );
  // Запит один на форму й архів; стан показуємо там, де натиснули.
  const [pending, setPending] = useState<ProfileRef | 'form' | null>(null);
  const [error, setError] = useState<{ source: ProfileRef | 'form'; message: string } | null>(null);

  const heading = useRef<HTMLHeadingElement>(null);
  const isChange = current !== null;

  // Кнопка «Змінити ціль» зникла, тому фокус переводимо на форму, яку вона відкрила.
  useEffect(() => {
    if (isChange) heading.current?.focus({ preventScroll: true });
  }, [isChange]);

  const professions = new Map(profiles.map(({ profession }) => [profession.key, profession.name]));
  const levels = profiles.filter(({ profession }) => profession.key === selected.profession.key);
  const isUnchanged = isSameProfile(selected, current);

  const changeProfession = (key: string) => {
    const options = profiles.filter(({ profession }) => profession.key === key);
    setSelected(options.find(({ level }) => level === selected.level) ?? options[0]!);
  };

  const save = async (target: ProfileRef, source: ProfileRef | 'form') => {
    setError(null);
    setPending(source);
    try {
      const { goal } = await send<{ goal: CareerGoal }>('PUT', '/career/goal', {
        profession: target.profession.key,
        level: target.level,
      });
      onSaved(goal);
    } catch (cause) {
      setError({
        source,
        message: cause instanceof ApiError ? cause.message : 'Не вдалося зберегти ціль.',
      });
      setPending(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      <Panel>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save(selected, 'form');
          }}
          className="grid gap-4 p-5 sm:p-6"
        >
          <h2 ref={heading} tabIndex={-1} className="text-xl font-bold tracking-tight outline-none">
            {current ? 'Змінити ціль' : 'Оберіть професію та рівень'}
          </h2>
          {!current && (
            <p className="-mt-2 text-muted">
              Ми покажемо, які знання для цього потрібні, і допоможемо перевірити свої.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            <Select
              label="Професія"
              value={selected.profession.key}
              onChange={changeProfession}
              options={[...professions].map(([value, label]) => ({ value, label }))}
            />
            <Select
              label="Професійний рівень"
              value={selected.level}
              onChange={(level) => setSelected(levels.find((item) => item.level === level)!)}
              options={levels.map(({ level }) => ({ value: level, label: LEVEL_NAMES[level] }))}
              hint={LEVEL_HINTS[selected.level]}
            />
          </div>
          <ProfileSummary profile={selected} />
          {current && !isUnchanged && <GoalChangeWarning />}
          {error?.source === 'form' && <ErrorNotice>{error.message}</ErrorNotice>}
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" disabled={pending !== null || isUnchanged}>
              {pending === 'form' ? 'Збереження…' : current ? 'Зберегти ціль' : 'Обрати ціль'}
            </Button>
            {current && (
              <Button variant="quiet" disabled={pending !== null} onClick={onCancel}>
                Скасувати
              </Button>
            )}
          </div>
        </form>
      </Panel>
      {current && (
        <PreviousGoals
          profiles={profiles}
          pending={pending}
          error={error}
          onReturn={(goal) => void save(goal, goal)}
        />
      )}
    </div>
  );
}

/** Що вивчатиме користувач; саму ціль уже видно в полях вибору. */
function ProfileSummary({
  profile: { profession, level, skills, topicCount },
}: {
  profile: CareerProfile;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3">
        <h3 className="font-semibold">
          {formatCount(topicCount, ['навчальна тема', 'навчальні теми', 'навчальних тем'])}
        </h3>
        <Link
          to={`/analytics?${new URLSearchParams({ profession: profession.key, level })}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          Переглянути вимоги вакансій <Icon name="arrow" className="size-4" />
        </Link>
      </div>
      <ul aria-label="Технології" className="flex flex-wrap gap-1.5">
        {skills.map((skill) => (
          <li key={skill}>
            <Badge tone="neutral">{skill}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

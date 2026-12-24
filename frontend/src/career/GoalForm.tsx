import { useState, type ReactNode } from 'react';
import { ApiError, send } from '../api';
import { Button } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
import { Select } from '../components/Select';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { formatCount } from '../format';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';
import { GoalChangeWarning } from './GoalChangeWarning';
import { PreviousGoals } from './PreviousGoals';
import { isSameProfile, type CareerGoal, type CareerProfile, type ProfileRef } from './types';

interface GoalFormProps {
  current: CareerGoal | null;
  onSaved: (goal: CareerGoal) => void;
  onCancel: () => void;
}

/** Завантажує опубліковані профілі та дає обрати один із них. */
export function GoalForm(props: GoalFormProps) {
  const state = useApi<{ profiles: CareerProfile[] }>('/career/profiles');

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <LoadError title="Не вдалося завантажити професії" retry={state.retry} />;
  }
  const { profiles } = state.data;
  if (profiles.length === 0) {
    return (
      <StateBox
        heading="h2"
        icon="inbox"
        title="Доступних професій ще немає"
        message="Вимоги й питання для професій ще готуються. Завітайте пізніше."
      />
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
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save(selected, 'form');
        }}
        className="grid gap-4 p-5 sm:p-6"
      >
        <h2 className="text-xl font-bold tracking-tight">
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
          />
        </div>
        <dl className="grid gap-x-6 gap-y-1 border-t border-line pt-4 text-sm sm:grid-cols-[120px_1fr] sm:gap-y-2">
          <Detail term="Навички">{selected.skills.join(', ')}</Detail>
          <Detail term="Обсяг">{formatCount(selected.topicCount, ['тема', 'теми', 'тем'])}</Detail>
        </dl>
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
      {current && (
        <PreviousGoals
          profiles={profiles}
          pending={pending}
          error={error}
          onReturn={(goal) => void save(goal, goal)}
        />
      )}
    </>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{term}</dt>
      <dd className="mb-2 font-semibold break-words sm:mb-0">{children}</dd>
    </>
  );
}

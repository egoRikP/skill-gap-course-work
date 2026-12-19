import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, send } from '../api';
import { Button } from '../components/Button';
import { ErrorNotice, WarningNotice } from '../components/Notice';
import { Select } from '../components/Select';
import { LoadingState, StateBox } from '../components/StateBox';
import { formatCount } from '../format';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';
import type { CareerGoal, CareerProfile } from './types';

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
    return (
      <StateBox
        role="alert"
        heading="h2"
        icon="alert"
        title="Не вдалося завантажити професії"
        message="Перевірте підключення та повторіть спробу."
        action={
          <Button variant="secondary" onClick={state.retry}>
            Спробувати ще раз
          </Button>
        }
      />
    );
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

const isSame = (a: Pick<CareerProfile, 'profession' | 'level'>, b: typeof a | null) =>
  a.profession.key === b?.profession.key && a.level === b.level;

function ProfilePicker({
  profiles,
  current,
  onSaved,
  onCancel,
}: GoalFormProps & { profiles: CareerProfile[] }) {
  const [selected, setSelected] = useState(
    () => profiles.find((profile) => isSame(profile, current)) ?? profiles[0]!,
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const professions = new Map(profiles.map(({ profession }) => [profession.key, profession.name]));
  const levels = profiles.filter(({ profession }) => profession.key === selected.profession.key);
  const isUnchanged = isSame(selected, current);

  const changeProfession = (key: string) => {
    const options = profiles.filter(({ profession }) => profession.key === key);
    setSelected(options.find(({ level }) => level === selected.level) ?? options[0]!);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const { goal } = await send<{ goal: CareerGoal }>('PUT', '/career/goal', {
        profession: selected.profession.key,
        level: selected.level,
      });
      onSaved(goal);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Не вдалося зберегти ціль.');
      setIsPending(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-4 p-5 sm:p-6">
      <h2 className="text-xl font-bold tracking-tight">
        {current ? 'Змінити ціль' : 'Оберіть професію та рівень'}
      </h2>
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
        <Detail term="Обсяг">
          {formatCount(selected.topicCount, ['тема', 'теми', 'тем'])}
        </Detail>
      </dl>
      {current && !isUnchanged && (
        <WarningNotice>
          Поточний план буде архівовано, і для нової цілі почнеться новий.
        </WarningNotice>
      )}
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" disabled={isPending || isUnchanged}>
          {isPending ? 'Збереження…' : 'Зберегти ціль'}
        </Button>
        {current && (
          <Button variant="quiet" disabled={isPending} onClick={onCancel}>
            Скасувати
          </Button>
        )}
      </div>
    </form>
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

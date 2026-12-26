import { Button } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { LoadError } from '../components/StateBox';
import { formatDate } from '../format';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';
import { isSameProfile, type CareerProfile, type PreviousGoal, type ProfileRef } from './types';

interface PreviousGoalsProps {
  /** Опубліковані профілі: повернутися можна лише до них. */
  profiles: CareerProfile[];
  /** Що саме зберігаємо; доки не null, інші дії вимкнено. */
  pending: ProfileRef | 'form' | null;
  error: { source: ProfileRef | 'form'; message: string } | null;
  onReturn: (goal: PreviousGoal) => void;
}

/** Архів цілей окремим блоком під формою зміни: коли ціль була поточною, з яким результатом, і повернення. */
export function PreviousGoals({ profiles, pending, error, onReturn }: PreviousGoalsProps) {
  const state = useApi<{ goals: PreviousGoal[] }>('/career/goals/previous');

  if (state.status === 'loading') return null;
  if (state.status === 'error') {
    return (
      <Panel>
        <LoadError title="Не вдалося завантажити попередні цілі" retry={state.retry} />
      </Panel>
    );
  }
  const { goals } = state.data;
  if (goals.length === 0) return null;

  return (
    <Panel aria-labelledby="previous-goals" className="p-5 sm:p-6">
      <h2 id="previous-goals" className="text-xl font-bold tracking-tight">
        Попередні цілі
      </h2>
      <p className="mt-1 text-sm text-muted">
        Підтверджені рівні збережуться, але дорожню карту потрібно буде сформувати знову.
      </p>
      <ul className="mt-4 divide-y divide-line">
        {goals.map((goal) => {
          const name = `${goal.profession.name} · ${LEVEL_NAMES[goal.level]}`;
          return (
            <li
              key={name}
              className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <p className="font-semibold break-words">{name}</p>
                <p className="text-sm text-muted">{periodOf(goal)}</p>
                <p className="text-sm text-muted">
                  {goal.completedAt && (
                    <span className="font-semibold text-success">Ціль досягнуто · </span>
                  )}
                  Підтверджено {goal.knownTopicCount} з {goal.topicCount} тем
                </p>
              </div>
              {profiles.some((profile) => isSameProfile(profile, goal)) ? (
                <Button
                  variant="secondary"
                  aria-label={`Повернутися до цілі ${name}`}
                  disabled={pending !== null}
                  onClick={() => onReturn(goal)}
                >
                  {pending === goal ? 'Збереження…' : 'Повернутися'}
                </Button>
              ) : (
                <p className="text-sm text-muted">Більше недоступна</p>
              )}
              {error?.source === goal && (
                <div className="sm:col-span-2">
                  <ErrorNotice>{error.message}</ErrorNotice>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** «1 грудня 2026 р. – 20 грудня 2026 р.», а в межах одного дня — одна дата. */
function periodOf({ selectedAt, archivedAt }: PreviousGoal): string {
  const [from, to] = [formatDate(new Date(selectedAt)), formatDate(new Date(archivedAt))];
  return from === to ? from : `${from} – ${to}`;
}

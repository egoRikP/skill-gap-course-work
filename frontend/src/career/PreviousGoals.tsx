import { Button } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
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

/** Архів цілей під формою зміни: коли ціль була поточною, з яким результатом, і повернення. */
export function PreviousGoals({ profiles, pending, error, onReturn }: PreviousGoalsProps) {
  const state = useApi<{ goals: PreviousGoal[] }>('/career/goals/previous');

  if (state.status === 'loading') return null;
  if (state.status === 'error') {
    return (
      <div className="border-t border-line">
        <LoadError title="Не вдалося завантажити попередні цілі" retry={state.retry} />
      </div>
    );
  }
  const { goals } = state.data;
  if (goals.length === 0) return null;

  return (
    <section aria-labelledby="previous-goals" className="border-t border-line">
      <div className="px-5 pt-5 pb-3 sm:px-6">
        <h3 id="previous-goals" className="text-lg font-bold tracking-tight">
          Попередні цілі
        </h3>
        <p className="mt-1 text-sm text-muted">
          Після повернення дорожню карту потрібно сформувати знову. Підтверджені рівні збережуться.
        </p>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {goals.map((goal) => {
          const name = `${goal.profession.name} · ${LEVEL_NAMES[goal.level]}`;
          return (
            <li
              key={name}
              className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6"
            >
              <div className="min-w-0">
                <p className="font-semibold break-words">{name}</p>
                <p className="text-sm text-muted">{periodOf(goal)}</p>
                <p className="text-sm text-muted">
                  {goal.completedAt && (
                    <span className="font-semibold text-success">Ціль досягнуто · </span>
                  )}
                  Зараз підтверджено {goal.knownTopicCount} з {goal.topicCount} тем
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
    </section>
  );
}

/** «1 грудня 2026 р. – 20 грудня 2026 р.», а в межах одного дня — одна дата. */
function periodOf({ selectedAt, archivedAt }: PreviousGoal): string {
  const [from, to] = [formatDate(new Date(selectedAt)), formatDate(new Date(archivedAt))];
  return from === to ? from : `${from} – ${to}`;
}

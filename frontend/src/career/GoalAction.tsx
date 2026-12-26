import { useEffect, useRef, useState } from 'react';
import { ApiError, send } from '../api';
import { useAuth } from '../auth/AuthContext';
import type { FromState } from '../auth/guards';
import { Button, ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';
import { ErrorNotice } from '../components/Notice';
import { LEVEL_NAMES } from '../market/types';
import { useApi } from '../useApi';
import { GoalChangeWarning } from './GoalChangeWarning';
import { isSameProfile, type CareerGoal, type ProfileRef } from './types';

interface GoalActionProps {
  target: ProfileRef;
  /** Чи опубліковано профіль, тобто чи можна обрати його ціллю. */
  isAvailable: boolean;
}

/** Кнопка цілі для вибраних професії та рівня; гостя спершу веде до реєстрації. */
export function GoalAction(props: GoalActionProps) {
  const { session } = useAuth();
  // Ціль попереднього користувача цієї вкладки новому не показуємо.
  if (session.status === 'user') return <Loader key={session.user.id} {...props} />;
  return session.status === 'guest' && props.isAvailable ? <GuestAction {...props} /> : null;
}

/** Після входу повертає до тих самих професії та рівня; ціль користувач підтверджує сам. */
function GuestAction({ target }: GoalActionProps) {
  const search = new URLSearchParams({ profession: target.profession.key, level: target.level });
  const from = { pathname: '/analytics', search: `?${search}`, hash: '' };
  return (
    <ButtonLink to="/register" state={{ from } satisfies FromState}>
      <Icon name="target" className="size-4.5" /> Обрати як ціль
    </ButtonLink>
  );
}

/** Без цих даних аналітика працює, тому завантаження й помилку не показуємо. */
function Loader(props: GoalActionProps) {
  const goal = useApi<{ goal: CareerGoal | null }>('/career/goal');
  if (goal.status !== 'success') return null;
  return <Action initial={goal.data.goal} {...props} />;
}

interface ActionProps extends GoalActionProps {
  initial: CareerGoal | null;
}

const nameOf = ({ profession, level }: ProfileRef) => `${profession.name} · ${LEVEL_NAMES[level]}`;

function Action({ initial, target, isAvailable }: ActionProps) {
  const [goal, setGoal] = useState(initial);
  const [isPending, setIsPending] = useState(false);
  // Запит і помилка стосуються конкретного профілю: після зміни фільтрів вони неактуальні.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<{ name: string; message: string } | null>(null);
  // Після скасування фокус повертаємо на кнопку, з якої почали.
  const [hasAsked, setHasAsked] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const link = useRef<HTMLAnchorElement>(null);
  const name = nameOf(target);

  // Натиснута кнопка зникає, тож фокус переходить на посилання, яке її замінило.
  useEffect(() => {
    if (isSaved) link.current?.focus();
  }, [isSaved, goal]);

  if (isSameProfile(target, goal)) {
    return (
      <>
        <ButtonLink ref={link} to="/goal" variant="secondary">
          <Icon name="target" className="size-4.5" /> Мій розвиток
        </ButtonLink>
        {isSaved && (
          <p role="status" className="sr-only">
            Ціль збережено: {name}
          </p>
        )}
      </>
    );
  }
  if (!isAvailable) return null;

  const save = async () => {
    setError(null);
    setIsPending(true);
    try {
      const saved = await send<{ goal: CareerGoal }>('PUT', '/career/goal', {
        profession: target.profession.key,
        level: target.level,
      });
      setGoal(saved.goal);
      setIsSaved(true);
    } catch (cause) {
      setError({
        name,
        message: cause instanceof ApiError ? cause.message : 'Не вдалося зберегти ціль.',
      });
    }
    setConfirming(null);
    setHasAsked(false);
    setIsPending(false);
  };

  return (
    <>
      {confirming !== name && (
        <Button
          variant={goal ? 'secondary' : 'primary'}
          autoFocus={hasAsked}
          disabled={isPending}
          onClick={() => {
            if (!goal) return void save();
            setError(null);
            setHasAsked(true);
            setConfirming(name);
          }}
        >
          <Icon name="target" className="size-4.5" />
          {isPending ? 'Збереження…' : goal ? 'Змінити ціль' : 'Обрати як ціль'}
        </Button>
      )}
      {goal && confirming === name && (
        <div role="group" aria-label="Підтвердження зміни цілі" className="grid w-full gap-3">
          <GoalChangeWarning>
            <strong className="block font-semibold">
              Змінити ціль з «{nameOf(goal)}» на «{name}»?
            </strong>
          </GoalChangeWarning>
          <div className="flex flex-wrap gap-2.5">
            <Button disabled={isPending} onClick={() => void save()}>
              {isPending ? 'Збереження…' : 'Так, змінити'}
            </Button>
            <Button
              variant="quiet"
              autoFocus
              disabled={isPending}
              onClick={() => setConfirming(null)}
            >
              Скасувати
            </Button>
          </div>
        </div>
      )}
      {error?.name === name && (
        <div className="w-full">
          <ErrorNotice>{error.message}</ErrorNotice>
        </div>
      )}
    </>
  );
}

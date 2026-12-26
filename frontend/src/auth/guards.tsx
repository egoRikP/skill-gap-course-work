import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { Button, ButtonLink } from '../components/Button';
import { LoadingState, StateBox } from '../components/StateBox';
import { useAuth } from './AuthContext';

/** Стан переходу на вхід: сторінка, яку хотів відкрити гість. */
export interface FromState {
  from?: Pick<Location, 'pathname' | 'search' | 'hash'>;
}

/** Персональні сторінки. Це лише навігація: доступ до даних перевіряє сервер. */
export function RequireUser() {
  const { session, retry } = useAuth();
  const location = useLocation();

  switch (session.status) {
    case 'loading':
      return <LoadingState />;
    case 'error':
      return (
        <StateBox
          role="alert"
          icon="alert"
          title="Не вдалося перевірити вхід"
          message="Сервер тимчасово недоступний. Ваш вхід збережено, спробуйте ще раз."
          action={
            <Button variant="secondary" onClick={retry}>
              Спробувати ще раз
            </Button>
          }
        />
      );
    case 'guest':
      return <Navigate to="/login" replace state={{ from: location } satisfies FromState} />;
    case 'user':
      // Новий користувач у цій самій вкладці не має бачити даних попереднього.
      return <Outlet key={session.user.id} />;
  }
}

/** Сторінки адміністратора; вкладається в RequireUser. */
export function RequireAdmin() {
  const { session } = useAuth();
  if (session.status === 'user' && session.user.role === 'ADMIN') return <Outlet />;
  return (
    <>
      <title>Недостатньо прав — Skill-Gap</title>
      <StateBox
        icon="alert"
        title="Недостатньо прав"
        message="Ця сторінка доступна лише адміністратору."
        action={<ButtonLink to="/">На головну</ButtonLink>}
      />
    </>
  );
}

/** Вхід і реєстрація; після успіху повертає на сторінку, яку хотіли відкрити. */
export function GuestOnly() {
  const { session } = useAuth();
  const state = useLocation().state as FromState | null;

  if (session.status === 'loading') return <LoadingState />;
  if (session.status === 'user') return <Navigate to={state?.from ?? '/goal'} replace />;
  return <Outlet />;
}

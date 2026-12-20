import { useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { googleError, openGoogle } from '../auth/google';
import { GoogleButton } from '../auth/GoogleButton';
import { ButtonLink } from '../components/Button';
import { NARROW_WRAP } from '../components/Layout';
import { ErrorNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { useApi } from '../useApi';

const ROLES = { USER: 'Користувач', ADMIN: 'Адміністратор' } as const;

export function ProfilePage() {
  const { session } = useAuth();
  if (session.status !== 'user') return null;

  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <title>Профіль — Skill-Gap</title>
      <PageHeading title="Профіль" />
      <Panel aria-labelledby="account-title" className="p-5 sm:p-6">
        <h2 id="account-title" className="text-xl font-bold tracking-tight">
          Обліковий запис
        </h2>
        <dl className="mt-4 grid gap-x-6 gap-y-1 border-t border-line pt-4 sm:grid-cols-[120px_1fr] sm:gap-y-3">
          <dt className="text-muted">Email</dt>
          <dd className="mb-2 font-semibold break-words sm:mb-0">{session.user.email}</dd>
          <dt className="text-muted">Роль</dt>
          <dd className="font-semibold">{ROLES[session.user.role]}</dd>
        </dl>
      </Panel>
      <GooglePanel />
      <Panel aria-labelledby="goal-title" className="mt-4 p-5 sm:p-6">
        <h2 id="goal-title" className="text-xl font-bold tracking-tight">
          Кар’єрна ціль
        </h2>
        <p className="mt-1.5 mb-4 text-muted">
          Професія та рівень, за якими добираються теми для діагностики.
        </p>
        <ButtonLink to="/goal">Моя ціль</ButtonLink>
      </Panel>
    </div>
  );
}

/** Другий спосіб входу; прихований, якщо його не налаштовано на сервері. */
function GooglePanel() {
  const [params] = useSearchParams();
  const google = useApi<{ available: boolean; linked: boolean }>('/auth/google/link');
  if (google.status !== 'success' || !google.data.available) return null;

  const { linked } = google.data;
  const error = googleError(params);
  return (
    <Panel aria-labelledby="google-title" className="mt-4 p-5 sm:p-6">
      <h2 id="google-title" className="text-xl font-bold tracking-tight">
        Вхід через Google
      </h2>
      {error && (
        <div className="mt-3">
          <ErrorNotice>{error}</ErrorNotice>
        </div>
      )}
      {linked ? (
        <p role="status" className="mt-1.5 text-muted">
          Підключено. Ви можете входити через свій акаунт Google.
        </p>
      ) : (
        <>
          <p className="mt-1.5 mb-4 text-muted">
            Підключіть акаунт Google, щоб входити без пароля. Пароль також діятиме.
          </p>
          <GoogleButton
            label="Підключити Google"
            className="justify-self-start"
            open={() => openGoogle('link')}
          />
        </>
      )}
    </Panel>
  );
}

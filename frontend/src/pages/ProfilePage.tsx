import { useAuth } from '../auth/AuthContext';
import { ButtonLink } from '../components/Button';
import { WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';

const ROLES = { USER: 'Користувач', ADMIN: 'Адміністратор' } as const;

export function ProfilePage() {
  const { session } = useAuth();
  if (session.status !== 'user') return null;

  return (
    <div className={`${WRAP} py-7 sm:py-10`}>
      <title>Профіль — Skill-Gap</title>
      <PageHeading title="Профіль" />
      <Panel aria-labelledby="account-title" className="max-w-2xl p-5 sm:p-6">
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
      <Panel aria-labelledby="goal-title" className="mt-4 max-w-2xl p-5 sm:p-6">
        <h2 id="goal-title" className="text-xl font-bold tracking-tight">
          Кар’єрна ціль
        </h2>
        <p className="mt-1.5 mb-4 text-muted">
          Професія та рівень, за якими добираються теми для діагностики.
        </p>
        <ButtonLink to="/goal">Перейти до цілі</ButtonLink>
      </Panel>
    </div>
  );
}

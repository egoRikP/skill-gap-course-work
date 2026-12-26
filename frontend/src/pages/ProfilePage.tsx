import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { GooglePanel } from '../auth/GooglePanel';
import { NARROW_WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';

export function ProfilePage() {
  const { session, setUser } = useAuth();
  const [googleVersion, setGoogleVersion] = useState(0);
  if (session.status !== 'user') return null;
  const { user } = session;

  function handleUnlink() {
    setUser({ ...user, avatarUrl: null });
    setGoogleVersion(googleVersion + 1);
  }

  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <title>Профіль — Skill-Gap</title>
      <PageHeading title="Профіль" />
      <Panel aria-labelledby="account-title" className="p-5 sm:p-6">
        <h2 id="account-title" className="text-xl font-bold tracking-tight">
          Акаунт
        </h2>
        <dl className="mt-4 grid gap-x-6 gap-y-1 border-t border-line pt-4 sm:grid-cols-[120px_1fr]">
          <dt className="text-muted">Основна пошта</dt>
          <dd className="font-semibold break-words">{user.email}</dd>
        </dl>
      </Panel>
      {/* Після від’єднання панель завантажує стан заново. */}
      <GooglePanel key={googleVersion} onUnlink={handleUnlink} />
    </div>
  );
}

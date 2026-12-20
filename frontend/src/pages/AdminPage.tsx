import { useState } from 'react';
import { ImportForm } from '../admin/ImportForm';
import { ProfileRow } from '../admin/ProfileRow';
import type { ImportKind, ProfileList } from '../admin/types';
import { Button } from '../components/Button';
import { WRAP } from '../components/Layout';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadingState, StateBox } from '../components/StateBox';
import { useApi } from '../useApi';

export function AdminPage() {
  const [importing, setImporting] = useState<ImportKind | null>(null);
  // Новий key перечитує профілі: імпорт міг змінити їхній склад і готовність.
  const [version, setVersion] = useState(0);
  const form = (kind: ImportKind) => ({
    kind,
    disabled: importing !== null,
    onPendingChange: (isPending: boolean) => setImporting(isPending ? kind : null),
    onImported: () => setVersion((current) => current + 1),
  });

  return (
    <div className={`${WRAP} py-7 sm:py-10`}>
      <title>Адміністрування — Skill-Gap</title>
      <PageHeading
        title="Адміністрування"
        intro="Імпорт перевірених даних і публікація професійних профілів."
      />
      <div className="grid max-w-3xl gap-4">
        <Panel aria-labelledby="import-title" className="overflow-hidden">
          <div className="px-5 py-4 sm:px-6">
            <h2 id="import-title" className="text-lg font-bold tracking-tight">
              Імпорт даних
            </h2>
            <p className="mt-1 text-sm text-muted">
              Файл JSON до 10 МБ. Якщо в ньому є помилка, жодні дані не змінюються. Плани
              користувачів імпорт не перебудовує.
            </p>
          </div>
          <div className="divide-y divide-line border-t border-line">
            <ImportForm
              {...form('content')}
              label="Каталог і контент (content.json)"
              hint="Професії, теми, профілі, питання й матеріали. Помилкове питання вимикають полем active: false."
            />
            <ImportForm
              {...form('vacancies')}
              label="Вакансії (vacancies.json)"
              hint="Імпортуйте після каталогу й до публікації профілю: від них залежать ваги навичок."
            />
          </div>
        </Panel>
        <Panel aria-labelledby="profiles-title" className="overflow-hidden">
          <h2
            id="profiles-title"
            className="border-b border-line px-5 py-4 text-lg font-bold tracking-tight sm:px-6"
          >
            Професійні профілі
          </h2>
          <Profiles key={version} disabled={importing !== null} />
        </Panel>
      </div>
    </div>
  );
}

function Profiles({ disabled }: { disabled: boolean }) {
  const state = useApi<ProfileList>('/admin/profiles');
  const [updated, setUpdated] = useState<ProfileList | null>(null);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return (
      <StateBox
        role="alert"
        heading="h2"
        icon="alert"
        title="Не вдалося завантажити профілі"
        message="Перевірте підключення та повторіть спробу."
        action={
          <Button variant="secondary" onClick={state.retry}>
            Спробувати ще раз
          </Button>
        }
      />
    );
  }
  const { profiles, minSampleSize } = updated ?? state.data;
  if (profiles.length === 0) {
    return (
      <StateBox
        heading="h2"
        icon="inbox"
        title="Профілів ще немає"
        message="Імпортуйте файл content.json, щоб додати професії та профілі."
      />
    );
  }
  return (
    <ul className="divide-y divide-line">
      {profiles.map((profile) => (
        <ProfileRow
          key={`${profile.profession.key}/${profile.level}`}
          profile={profile}
          minSampleSize={minSampleSize}
          disabled={disabled}
          onPublished={setUpdated}
        />
      ))}
    </ul>
  );
}

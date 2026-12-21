import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ApiError, send } from '../api';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { useApi } from '../useApi';
import { googleError, openGoogle } from './google';

interface GoogleLink {
  available: boolean;
  linked: boolean;
  /** null — не підключено або пошта ще невідома. */
  email: string | null;
  hasPassword: boolean;
}

/** Другий спосіб входу; прихований, якщо його не налаштовано на сервері. */
export function GooglePanel({ onUnlink }: { onUnlink: () => void }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [isConfirming, setIsConfirming] = useState(false);
  const google = useApi<GoogleLink>('/auth/google/link');
  if (google.status !== 'success' || !google.data.available) return null;

  const { linked, email, hasPassword } = google.data;
  const error = googleError(params);

  async function unlink(password: string) {
    await send('POST', '/auth/google/unlink', { password });
    // Результат попереднього підключення в адресі вже неактуальний.
    await navigate('/profile', { replace: true });
    onUnlink();
  }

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
        <>
          <p role="status" className="mt-1.5 text-muted">
            Підключено. Ви можете входити через свій акаунт Google.
          </p>
          <dl className="mt-4 grid gap-x-6 gap-y-1 border-t border-line pt-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-muted">Пошта Google</dt>
            <dd className="font-semibold break-words">
              {email ?? 'Стане відома після наступного входу через Google'}
            </dd>
          </dl>
          <p className="mt-3 text-sm text-muted">
            Ця пошта потрібна лише для входу через Google і не змінює основної.
          </p>
        </>
      ) : (
        <p role="status" className="mt-1.5 text-muted">
          Підключіть акаунт Google, щоб входити без пароля. Пароль також діятиме. Пошта Google може
          відрізнятися від основної.
        </p>
      )}
      {linked && !hasPassword ? (
        <p className="mt-3 text-sm text-muted">
          Від’єднати Google не можна: це єдиний спосіб входу до вашого профілю.
        </p>
      ) : isConfirming ? (
        <PasswordForm
          submitLabel={linked ? 'Від’єднати' : 'Продовжити з Google'}
          submit={linked ? unlink : (password) => openGoogle('link', { password })}
          onCancel={() => setIsConfirming(false)}
        />
      ) : (
        <Button variant="secondary" className="mt-4" onClick={() => setIsConfirming(true)}>
          {linked ? 'Від’єднати Google' : 'Підключити Google'}
        </Button>
      )}
    </Panel>
  );
}

interface PasswordFormProps {
  submitLabel: string;
  submit: (password: string) => Promise<void>;
  onCancel: () => void;
}

/** Повторна автентифікація перед зміною способів входу. */
function PasswordForm({ submitLabel, submit, onCancel }: PasswordFormProps) {
  const [isPending, setIsPending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    const password = String(new FormData(event.currentTarget).get('password'));
    setFormError(undefined);
    setFieldError(password ? undefined : 'Введіть пароль');
    if (!password) return;

    setIsPending(true);
    try {
      await submit(password);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'INVALID_PASSWORD') {
        setFieldError(error.message);
      } else {
        setFormError(error instanceof ApiError ? error.message : 'Сталася неочікувана помилка');
      }
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="mt-4 grid max-w-[380px] gap-4">
      {formError && <ErrorNotice>{formError}</ErrorNotice>}
      <Field
        label="Пароль"
        name="password"
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        hint="Підтвердьте, що це ви: введіть пароль від профілю"
        error={fieldError}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Зачекайте…' : submitLabel}
        </Button>
        <Button variant="quiet" disabled={isPending} onClick={onCancel}>
          Скасувати
        </Button>
      </div>
    </form>
  );
}

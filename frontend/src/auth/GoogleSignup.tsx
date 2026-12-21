import { useState } from 'react';
import { ApiError, confirmGoogleSignup, send } from '../api';
import { Button } from '../components/Button';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { openGoogle } from './google';

interface GoogleSignupProps {
  email: string;
  /** Сторінка, яку хотів відкрити гість. */
  from: string;
  onCancel: () => void;
}

/** Акаунта з цим Google ще немає: створюємо його лише після явної згоди. */
export function GoogleSignup({ email, from, onCancel }: GoogleSignupProps) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<void>) {
    setError(undefined);
    setIsPending(true);
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Сталася неочікувана помилка');
      setIsPending(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[440px] px-4 py-8 sm:py-12">
      <Panel aria-labelledby="signup-title" className="p-5 sm:p-7">
        <h1 id="signup-title" className="text-2xl font-bold tracking-tight">
          Створити акаунт?
        </h1>
        <p className="mt-1.5 text-muted">
          Профілю, пов’язаного з цим Google-акаунтом, ще немає:
        </p>
        <p className="mt-3 font-semibold break-words">{email}</p>
        <div className="mt-5 grid gap-3">
          {error && <ErrorNotice>{error}</ErrorNotice>}
          <Button
            disabled={isPending}
            onClick={() =>
              run(async () => {
                // Повне завантаження, як і після звичайного повернення з Google.
                location.assign((await confirmGoogleSignup()).from);
              })
            }
          >
            Створити акаунт
          </Button>
          <Button
            variant="secondary"
            disabled={isPending}
            onClick={() => run(() => openGoogle('login', { from }))}
          >
            Вибрати інший Google-акаунт
          </Button>
          <Button
            variant="quiet"
            disabled={isPending}
            onClick={() =>
              run(async () => {
                await send('POST', '/auth/google/signup/cancel');
                onCancel();
              })
            }
          >
            Скасувати
          </Button>
        </div>
      </Panel>
    </div>
  );
}

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { ApiError, type Credentials, type User } from '../api';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { ErrorNotice } from '../components/Notice';
import { Panel } from '../components/Panel';
import { useApi } from '../useApi';
import { useAuth } from './AuthContext';
import { googleError, openGoogle } from './google';
import { GoogleButton } from './GoogleButton';
import type { FromState } from './guards';

type FieldErrors = Partial<Record<keyof Credentials, string>>;

interface AuthFormProps {
  title: string;
  intro: string;
  submitLabel: string;
  isNewPassword?: boolean;
  submit: (credentials: Credentials) => Promise<User>;
  /** Помилка, з якою відкрито сторінку. */
  initialError?: string | undefined;
  footer: ReactNode;
}

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

function validate({ email, password }: Credentials, isNewPassword: boolean): FieldErrors {
  const errors: FieldErrors = {};
  if (!email) errors.email = 'Введіть електронну пошту';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Введіть пошту у форматі name@example.com';
  }
  if (!password) errors.password = 'Введіть пароль';
  else if (isNewPassword && password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Пароль має містити щонайменше ${MIN_PASSWORD_LENGTH} символів`;
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = `Пароль має містити не більше ${MAX_PASSWORD_LENGTH} символів`;
  }
  return errors;
}

/** Розкладає помилку сервера на повідомлення біля полів і загальне. */
function fromServer(error: unknown): { fields: FieldErrors; form?: string } {
  if (!(error instanceof ApiError)) return { fields: {}, form: 'Сталася неочікувана помилка' };
  if (error.code === 'EMAIL_TAKEN') return { fields: { email: error.message } };

  const fields: FieldErrors = {};
  for (const { path, message } of error.issues) {
    if (path === 'email' || path === 'password') fields[path] ??= message;
  }
  return Object.keys(fields).length > 0 ? { fields } : { fields, form: error.message };
}

export function AuthForm({
  title,
  intro,
  submitLabel,
  isNewPassword = false,
  submit,
  initialError,
  footer,
}: AuthFormProps) {
  const { setUser } = useAuth();
  const form = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [params] = useSearchParams();
  const [formError, setFormError] = useState(initialError ?? googleError(params));
  const [isPending, setIsPending] = useState(false);
  const { from } = (useLocation().state as FromState | null) ?? {};
  // Якщо відповіді немає або вхід не налаштовано, лишається форма з паролем.
  const google = useApi<{ available: boolean }>('/auth/google');

  function showErrors(fields: FieldErrors, message?: string) {
    setFieldErrors(fields);
    setFormError(message);
    const firstInvalid = fields.email ? 'email' : fields.password ? 'password' : undefined;
    if (firstInvalid) form.current?.querySelector<HTMLElement>(`[name=${firstInvalid}]`)?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    const data = new FormData(event.currentTarget);
    const credentials = {
      email: String(data.get('email')).trim(),
      password: String(data.get('password')),
    };
    const errors = validate(credentials, isNewPassword);
    showErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsPending(true);
    try {
      // Далі GuestOnly сам переводить на потрібну сторінку.
      setUser(await submit(credentials));
    } catch (error) {
      const { fields, form: message } = fromServer(error);
      showErrors(fields, message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[440px] px-4 py-8 sm:py-12">
      <Panel className="p-5 sm:p-7">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-muted">{intro}</p>
        <form ref={form} noValidate onSubmit={handleSubmit} className="mt-5 grid gap-4">
          {formError && <ErrorNotice>{formError}</ErrorNotice>}
          <Field
            label="Електронна пошта"
            name="email"
            type="email"
            placeholder="name@example.com"
            autoComplete="username"
            required
            error={fieldErrors.email}
          />
          <Field
            label="Пароль"
            name="password"
            type="password"
            placeholder={isNewPassword ? 'Створіть пароль' : 'Введіть пароль'}
            autoComplete={isNewPassword ? 'new-password' : 'current-password'}
            required
            hint={isNewPassword ? `Щонайменше ${MIN_PASSWORD_LENGTH} символів` : undefined}
            error={fieldErrors.password}
          />
          <Button type="submit" disabled={isPending} className="mt-1 w-full">
            {isPending ? 'Зачекайте…' : submitLabel}
          </Button>
        </form>
        {google.status === 'success' && google.data.available && (
          <>
            <p className="my-4 flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
              або
            </p>
            <GoogleButton
              label={isNewPassword ? 'Зареєструватися через Google' : 'Увійти через Google'}
              className="w-full"
              open={() =>
                openGoogle(isNewPassword ? 'register' : 'login', {
                  from: from ? `${from.pathname}${from.search}${from.hash}` : '/goal',
                })
              }
            />
          </>
        )}
        <p className="mt-5 border-t border-line pt-4 text-center text-sm text-muted">{footer}</p>
      </Panel>
    </div>
  );
}

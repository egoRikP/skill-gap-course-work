import { Link, parsePath, useLocation, useNavigate, useSearchParams } from 'react-router';
import { login } from '../api';
import { AuthForm } from '../auth/AuthForm';
import { GoogleSignup } from '../auth/GoogleSignup';
import type { FromState } from '../auth/guards';
import { Button } from '../components/Button';
import { LoadingState, StateBox } from '../components/StateBox';
import { useApi } from '../useApi';

export function LoginPage() {
  const [params] = useSearchParams();
  return (
    <>
      <title>Вхід — Skill-Gap</title>
      {params.get('google') === 'confirm' ? <ConfirmSignup /> : <LoginForm />}
    </>
  );
}

/** Повернення з Google без профілю: дані для підтвердження зберігає сервер. */
function ConfirmSignup() {
  const navigate = useNavigate();
  const pending = useApi<{ signup: { email: string; from: string } | null }>('/auth/google/signup');

  if (pending.status === 'loading') return <LoadingState />;
  if (pending.status === 'error') {
    return (
      <StateBox
        role="alert"
        icon="alert"
        title="Не вдалося завершити вхід через Google"
        message="Сервер тимчасово недоступний. Спробуйте ще раз."
        action={
          <Button variant="secondary" onClick={pending.retry}>
            Спробувати ще раз
          </Button>
        }
      />
    );
  }
  const { signup } = pending.data;
  if (!signup) {
    return <LoginForm initialError="Час на підтвердження минув. Почніть вхід через Google ще раз." />;
  }
  const { pathname = '/goal', search = '', hash = '' } = parsePath(signup.from);
  const state: FromState = { from: { pathname, search, hash } };
  return <GoogleSignup {...signup} onCancel={() => navigate('/login', { replace: true, state })} />;
}

function LoginForm({ initialError }: { initialError?: string }) {
  const { state } = useLocation();
  return (
    <AuthForm
      initialError={initialError}
      title="Вхід"
      intro="Увійдіть, щоб продовжити роботу зі своєю ціллю."
      submitLabel="Увійти"
      submit={login}
      footer={
        <>
          Ще не маєте акаунта?{' '}
          <Link to="/register" state={state} className="font-semibold text-primary underline">
            Зареєструватися
          </Link>
        </>
      }
    />
  );
}

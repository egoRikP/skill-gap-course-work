import { Link, useLocation } from 'react-router';
import { login } from '../api';
import { AuthForm } from '../auth/AuthForm';

export function LoginPage() {
  const { state } = useLocation();
  return (
    <>
      <title>Вхід — Skill-Gap</title>
      <AuthForm
        title="Вхід"
        intro="Увійдіть, щоб продовжити роботу зі своїм профілем."
        submitLabel="Увійти"
        submit={login}
        footer={
          <>
            Ще не маєте облікового запису?{' '}
            <Link to="/register" state={state} className="font-semibold text-primary underline">
              Зареєструватися
            </Link>
          </>
        }
      />
    </>
  );
}

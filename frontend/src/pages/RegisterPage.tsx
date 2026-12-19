import { Link, useLocation } from 'react-router';
import { register } from '../api';
import { AuthForm } from '../auth/AuthForm';

export function RegisterPage() {
  const { state } = useLocation();
  return (
    <>
      <title>Реєстрація — Skill-Gap</title>
      <AuthForm
        title="Реєстрація"
        intro="Створіть обліковий запис, щоб зберігати свої результати."
        submitLabel="Зареєструватися"
        isNewPassword
        submit={register}
        footer={
          <>
            Уже маєте обліковий запис?{' '}
            <Link to="/login" state={state} className="font-semibold text-primary underline">
              Увійти
            </Link>
          </>
        }
      />
    </>
  );
}

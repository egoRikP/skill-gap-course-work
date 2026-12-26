import { useAuth } from '../auth/AuthContext';
import type { CareerGoal } from '../career/types';
import { Button, ButtonLink } from '../components/Button';
import { Icon, type IconName } from '../components/Icon';
import { WRAP } from '../components/Layout';
import { MarketPreview } from '../market/MarketPreview';
import { useApi } from '../useApi';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'search',
    title: 'Оберіть свою ціль',
    text: 'Виберіть професію та рівень, до якого прагнете.',
  },
  {
    icon: 'checklist',
    title: 'Визначте прогалини',
    text: 'Стартова перевірка допоможе визначити, які теми варто опрацювати.',
  },
  {
    icon: 'route',
    title: 'Отримайте дорожню карту',
    text: 'Дізнайтеся, які теми опрацювати першими і чому.',
  },
  {
    icon: 'compare',
    title: 'Розвивайте навички',
    text: 'Вивчайте матеріали, практикуйтеся й підтверджуйте рівень перевірками.',
  },
];

export function HomePage() {
  return (
    <>
      <title>Skill-Gap — аналіз вимог ІТ-вакансій і розвиток навичок</title>
      <section
        aria-labelledby="hero-title"
        className={`${WRAP} grid items-center gap-x-12 gap-y-8 py-8 sm:py-12 lg:grid-cols-2`}
      >
        <div>
          <h1
            id="hero-title"
            className="max-w-3xl text-[clamp(1.9rem,4.4vw,3.1rem)] leading-[1.12] font-bold tracking-[-0.04em]"
          >
            Дізнайтеся, яких навичок вам{' '}
            <span className="text-primary">бракує для роботи в&nbsp;ІТ</span>
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted sm:text-[17px]">
            Аналізуйте вимоги вакансій, визначайте прогалини у своїх знаннях та отримуйте
            персональний план розвитку.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <MainAction />
          </div>
        </div>
        <MarketPreview />
      </section>

      <section
        id="how-it-works"
        aria-labelledby="steps-title"
        className="border-y border-line bg-surface py-8 sm:py-10"
      >
        <div className={WRAP}>
          <h2 id="steps-title" className="text-2xl font-bold tracking-tight sm:text-[28px]">
            Як це працює
          </h2>
          <ol className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:gap-5">
            {STEPS.map(({ icon, title, text }, index) => (
              <li key={title} className="rounded-panel border border-line p-5 sm:p-6 lg:p-7">
                <div className="mb-4 flex items-center justify-between">
                  <span className="grid size-12 place-items-center rounded-xl bg-tint text-primary">
                    <Icon name={icon} className="size-6.5" />
                  </span>
                  <span aria-hidden="true" className="text-base font-semibold text-muted">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="text-lg font-semibold tracking-tight sm:text-xl">{title}</h3>
                <p className="mt-2 text-[17px] leading-relaxed text-muted sm:text-lg">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

/** Єдина частина головної, яка залежить від користувача. */
function MainAction() {
  const { session, retry } = useAuth();
  switch (session.status) {
    case 'loading':
      return <ActionPlaceholder />;
    case 'error':
      return <RetryAction message="Не вдалося перевірити вхід." onRetry={retry} />;
    case 'guest':
      return <ActionLink to="/register">Зареєструватися</ActionLink>;
    case 'user':
      return <GoalLink key={session.user.id} />;
  }
}

function GoalLink() {
  const state = useApi<{ goal: CareerGoal | null }>('/career/goal');
  if (state.status === 'loading') return <ActionPlaceholder />;
  if (state.status === 'error') {
    return <RetryAction message="Не вдалося завантажити ціль." onRetry={state.retry} />;
  }
  return <ActionLink to="/goal">{state.data.goal ? 'Мій розвиток' : 'Обрати ціль'}</ActionLink>;
}

function ActionLink({ to, children }: { to: string; children: string }) {
  return (
    <ButtonLink to={to}>
      {children} <Icon name="arrow" className="size-4" />
    </ButtonLink>
  );
}

/** Поки невідомо, яка дія потрібна, лише тримає для неї місце. */
function ActionPlaceholder() {
  return <div aria-hidden="true" className="h-11 w-44" />;
}

function RetryAction({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <>
      <p role="alert" className="w-full text-sm text-danger">
        {message}
      </p>
      <Button onClick={onRetry}>Спробувати ще раз</Button>
    </>
  );
}

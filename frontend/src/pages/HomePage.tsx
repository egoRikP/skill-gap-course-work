import { useAuth } from '../auth/AuthContext';
import { NextStep } from '../career/NextStep';
import { ButtonLink } from '../components/Button';
import { Icon, type IconName } from '../components/Icon';
import { WRAP } from '../components/Layout';
import { MarketPreview } from '../market/MarketPreview';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'search',
    title: 'Аналіз вимог вакансій',
    text: 'Подивіться, які технології найчастіше згадують у вакансіях вашої професії та рівня, як змінюється їхня частота і що згадують разом. Після цього оберіть свою професійну ціль.',
  },
  {
    icon: 'checklist',
    title: 'Діагностика знань',
    text: 'Пройдіть короткі перевірки з тем обраної цілі. Складність питань підлаштовується під ваші відповіді, а результат показує підтверджений рівень від 0 до 5.',
  },
  {
    icon: 'compare',
    title: 'Виявлення прогалин',
    text: 'Порівняйте свої рівні з потрібними для професії. Ви побачите, які вимоги вже виконано, де бракує знань і що ще не оцінено.',
  },
  {
    icon: 'route',
    title: 'Формування плану розвитку',
    text: 'Отримайте персональний план: що вивчати спочатку і чому. Після навчання перевірте знання знову, і план оновиться.',
  },
];

export function HomePage() {
  const isUser = useAuth().session.status === 'user';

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
          {isUser && (
            <div className="mt-6">
              <NextStep
                fallback={
                  <ButtonLink to="/goal">
                    Мій розвиток <Icon name="arrow" className="size-4" />
                  </ButtonLink>
                }
              />
            </div>
          )}
          <div className={`${isUser ? 'mt-2.5' : 'mt-6'} flex flex-wrap gap-2.5`}>
            {!isUser && (
              <ButtonLink to="/register">
                Зареєструватися <Icon name="arrow" className="size-4" />
              </ButtonLink>
            )}
            <ButtonLink to="/analytics" variant="secondary">
              Переглянути аналітику
            </ButtonLink>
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
                <p className="mt-2 text-base text-muted sm:text-[17px]">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

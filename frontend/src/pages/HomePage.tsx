import { useAuth } from '../auth/AuthContext';
import { NextStep } from '../career/NextStep';
import { ButtonLink } from '../components/Button';
import { CtaBanner } from '../components/CtaBanner';
import { Icon, type IconName } from '../components/Icon';
import { WRAP } from '../components/Layout';
import { MarketPreview } from '../market/MarketPreview';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'search',
    title: 'Аналіз вимог вакансій',
    text: 'Перегляньте вимоги до технологій за професією та рівнем і визначте свою кар’єрну ціль.',
  },
  {
    icon: 'checklist',
    title: 'Діагностика знань',
    text: 'Пройдіть діагностику, щоб визначити поточний рівень знань пріоритетних тем.',
  },
  {
    icon: 'compare',
    title: 'Виявлення прогалин',
    text: 'Порівняйте підтверджені знання з вимогами обраної професії та визначте пріоритети.',
  },
  {
    icon: 'route',
    title: 'Формування Roadmap',
    text: 'Отримайте впорядкований план навчання та діагностики потрібних тем.',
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
            персональну Roadmap.
          </p>
          {isUser && (
            <div className="mt-6">
              <NextStep
                fallback={
                  <ButtonLink to="/goal">
                    Моя ціль <Icon name="arrow" className="size-4" />
                  </ButtonLink>
                }
              />
            </div>
          )}
          <div className={`${isUser ? 'mt-2.5' : 'mt-6'} flex flex-wrap gap-2.5`}>
            {!isUser && (
              <ButtonLink to="/register">
                Розпочати <Icon name="arrow" className="size-4" />
              </ButtonLink>
            )}
            <ButtonLink to="/analytics" variant="secondary">
              Переглянути аналітику
            </ButtonLink>
          </div>
          <p className="mt-4 flex items-center gap-2 text-sm text-muted">
            <Icon name="chart" className="size-4 text-primary" />
            Ринкова аналітика доступна без реєстрації.
          </p>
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
          <ol className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {STEPS.map(({ icon, title, text }, index) => (
              <li key={title} className="rounded-panel border border-line p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl bg-tint text-primary">
                    <Icon name={icon} className="size-5.5" />
                  </span>
                  <span aria-hidden="true" className="text-xs font-semibold text-muted">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="font-semibold tracking-tight">{title}</h3>
                <p className="mt-1.5 text-sm text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {!isUser && (
        <div className={`${WRAP} py-8`}>
          <CtaBanner title={<>Сформуйте свій план розвитку в&nbsp;ІТ</>} action="Зареєструватися" />
        </div>
      )}
    </>
  );
}

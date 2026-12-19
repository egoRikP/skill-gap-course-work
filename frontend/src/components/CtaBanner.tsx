import type { ReactNode } from 'react';
import { ButtonLink } from './Button';
import { Icon } from './Icon';

/** Заклик до реєстрації для гостя. */
export function CtaBanner({ title, action }: { title: ReactNode; action: string }) {
  return (
    <section
      aria-labelledby="cta-title"
      className="flex flex-col gap-4 rounded-panel border border-gap bg-tint p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <div>
        <h2 id="cta-title" className="text-xl font-bold tracking-tight sm:text-[23px]">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-muted-strong">
          Оберіть кар’єрну ціль, перевірте свої знання та отримайте персональну Roadmap.
        </p>
      </div>
      <ButtonLink to="/register">
        {action} <Icon name="arrow" className="size-4" />
      </ButtonLink>
    </section>
  );
}

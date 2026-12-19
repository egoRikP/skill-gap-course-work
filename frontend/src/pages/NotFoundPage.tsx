import { ButtonLink } from '../components/Button';
import { StateBox } from '../components/StateBox';

export function NotFoundPage() {
  return (
    <>
      <title>Сторінку не знайдено — Skill-Gap</title>
      <StateBox
        icon="search"
        title="Сторінку не знайдено"
        message="Можливо, посилання застаріло або в адресі є помилка."
        action={<ButtonLink to="/">На головну</ButtonLink>}
      />
    </>
  );
}

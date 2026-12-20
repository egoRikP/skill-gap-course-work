import { ButtonLink } from '../components/Button';
import { Panel } from '../components/Panel';
import { StateBox } from '../components/StateBox';

/** Персональні сторінки, які потребують цілі. */
export function NoGoalState({ message }: { message: string }) {
  return (
    <Panel className="max-w-3xl">
      <StateBox
        heading="h2"
        icon="checklist"
        title="Спершу оберіть ціль"
        message={message}
        action={<ButtonLink to="/goal">Обрати ціль</ButtonLink>}
      />
    </Panel>
  );
}

import { Icon } from '../components/Icon';

/** Позначка технології, яку вивчають у вибраному профілі; значення пояснює LearningLegend. */
export function LearningIcon() {
  return (
    <span className="self-center text-primary">
      <Icon name="book" className="size-4" />
      <span className="sr-only">Доступне навчання</span>
    </span>
  );
}

export function LearningLegend() {
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted">
      <Icon name="book" className="size-4 text-primary" /> Доступне навчання в Skill-Gap
    </p>
  );
}

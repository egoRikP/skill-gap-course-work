import { Button } from './Button';

interface ShowAllButtonProps {
  isExpanded: boolean;
  setIsExpanded: (isExpanded: boolean) => void;
  /** Що відкриє кнопка, наприклад «Показати всі (20)». */
  label: string;
  /** id переліку, який розгортаємо. */
  controls: string;
  className?: string;
}

export function ShowAllButton({
  isExpanded,
  setIsExpanded,
  label,
  controls,
  className = '',
}: ShowAllButtonProps) {
  return (
    <Button
      variant="quiet"
      aria-expanded={isExpanded}
      aria-controls={controls}
      onClick={() => setIsExpanded(!isExpanded)}
      className={`text-primary ${className}`}
    >
      {isExpanded ? 'Згорнути' : label}
    </Button>
  );
}

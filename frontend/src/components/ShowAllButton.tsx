import { Button } from './Button';
import { Icon } from './Icon';

interface ShowAllButtonProps {
  isExpanded: boolean;
  setIsExpanded: (isExpanded: boolean) => void;
  /** id переліку, який розгортаємо. */
  controls: string;
}

export function ShowAllButton({ isExpanded, setIsExpanded, controls }: ShowAllButtonProps) {
  return (
    <div className="mt-2 text-center">
      <Button
        variant="quiet"
        aria-expanded={isExpanded}
        aria-controls={controls}
        onClick={() => setIsExpanded(!isExpanded)}
        className="text-muted"
      >
        {isExpanded ? 'Згорнути' : 'Показати більше'}
        <Icon
          name="down"
          className={`size-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
        />
      </Button>
    </div>
  );
}

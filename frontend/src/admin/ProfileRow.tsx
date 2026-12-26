import { useState } from 'react';
import { ApiError, send } from '../api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorNotice, WarningNotice } from '../components/Notice';
import { formatDate, formatVacancies } from '../format';
import { LEVEL_NAMES } from '../market/types';
import { IssueList } from './IssueList';
import type { AdminProfile, ProfileList } from './types';

const STATUSES = {
  DRAFT: { label: 'Чернетка', tone: 'pending' },
  PUBLISHED: { label: 'Опубліковано', tone: 'accent' },
  ARCHIVED: { label: 'В архіві', tone: 'neutral' },
} as const;

interface ProfileRowProps {
  profile: AdminProfile;
  minSampleSize: number;
  /** Під час імпорту склад профілю може змінитися, тому публікацію вимкнено. */
  disabled: boolean;
  onPublished: (list: ProfileList) => void;
}

export function ProfileRow({ profile, minSampleSize, disabled, onPublished }: ProfileRowProps) {
  const { profession, level, status, publishedAt, sampleSize, issues } = profile;
  const [isConfirming, setIsConfirming] = useState(false);
  // Після скасування чи помилки фокус повертаємо на кнопку, з якої почали.
  const [hasAsked, setHasAsked] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const name = `${profession.name} ${LEVEL_NAMES[level]}`;
  const isDraft = status === 'DRAFT';
  const isReady = isDraft && issues.length === 0;

  const publish = async () => {
    setError(null);
    setIsPending(true);
    try {
      onPublished(
        await send<ProfileList>('POST', '/admin/profiles/publish', {
          profession: profession.key,
          level,
        }),
      );
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause : new ApiError('Не вдалося опублікувати профіль.'),
      );
    }
    setIsConfirming(false);
    setIsPending(false);
  };

  return (
    <li className="grid grid-cols-1 gap-1.5 px-5 py-3 sm:px-6">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 font-semibold break-words">{name}</h3>
        <span className="shrink-0">
          <Badge tone={STATUSES[status].tone}>{STATUSES[status].label}</Badge>
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap gap-x-4 text-sm text-muted">
          {publishedAt && <span>Опубліковано {formatDate(new Date(publishedAt))}</span>}
          <span>{formatVacancies(sampleSize)} у вибірці</span>
        </p>
        {isReady && !isConfirming && (
          <Button
            variant="secondary"
            aria-label={`Опублікувати: ${name}`}
            autoFocus={hasAsked}
            disabled={disabled}
            onClick={() => {
              setHasAsked(true);
              setIsConfirming(true);
            }}
          >
            Опублікувати
          </Button>
        )}
      </div>
      {isDraft && !isReady && (
        <div className="text-sm">
          <p className="font-semibold">Ще не можна опублікувати:</p>
          <IssueList issues={issues.map((message) => ({ path: '', message }))} />
        </div>
      )}
      {isReady && isConfirming && (
        <>
          <WarningNotice>
            Опублікувати профіль? Вимоги, ваги й залежності тем буде зафіксовано назавжди.
            {sampleSize < minSampleSize &&
              ` У вибірці менше ${minSampleSize} вакансій, тому ваги визначить лише експертна оцінка. Можливо, спершу варто імпортувати вакансії.`}
          </WarningNotice>
          <div className="flex flex-wrap gap-2.5">
            <Button disabled={disabled || isPending} onClick={() => void publish()}>
              {isPending ? 'Публікуємо…' : 'Так, опублікувати'}
            </Button>
            <Button
              variant="quiet"
              autoFocus
              disabled={isPending}
              onClick={() => setIsConfirming(false)}
            >
              Скасувати
            </Button>
          </div>
        </>
      )}
      {error && (
        <ErrorNotice>
          <p className="font-semibold">{error.message}</p>
          {error.issues.length > 0 && <IssueList issues={error.issues} />}
        </ErrorNotice>
      )}
    </li>
  );
}

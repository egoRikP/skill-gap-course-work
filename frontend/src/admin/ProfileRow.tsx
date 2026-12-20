import { useState } from 'react';
import { ApiError, send } from '../api';
import { Button } from '../components/Button';
import { ErrorNotice, WarningNotice } from '../components/Notice';
import { formatDate, formatVacancies } from '../format';
import { LEVEL_NAMES } from '../market/types';
import { IssueList } from './IssueList';
import type { AdminProfile, ProfileList } from './types';

const STATUSES = {
  DRAFT: { label: 'Draft', style: 'border-dashed border-control text-muted' },
  PUBLISHED: { label: 'Published', style: 'border-gap bg-tint text-primary' },
  ARCHIVED: { label: 'Archived', style: 'border-line text-muted' },
};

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
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const name = `${profession.name} · ${LEVEL_NAMES[level]}`;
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
    <li className="grid grid-cols-1 gap-3 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold break-words">{name}</h3>
          <p className="text-sm text-muted">
            {publishedAt && `Опубліковано ${formatDate(new Date(publishedAt))} · `}
            {formatVacancies(sampleSize)} у вибірці
          </p>
          <span
            className={`mt-1.5 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUSES[status].style}`}
          >
            {STATUSES[status].label}
          </span>
        </div>
        {isReady && !isConfirming && (
          <Button
            variant="secondary"
            aria-label={`Опублікувати: ${name}`}
            disabled={disabled}
            onClick={() => setIsConfirming(true)}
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

import { useState } from 'react';
import type { User } from '../api';

const COLORS = [
  'bg-indigo-100 text-indigo-700',
  'bg-sky-100 text-sky-800',
  'bg-emerald-100 text-emerald-800',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-800',
  'bg-violet-100 text-violet-800',
];

/** Фото Google або перша літера основної пошти. Поруч завжди є текст, тому аватар декоративний. */
export function Avatar({ user, className }: { user: User; className: string }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const shape = `shrink-0 rounded-full ${className}`;

  if (user.avatarUrl && user.avatarUrl !== failedUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(user.avatarUrl ?? undefined)}
        className={`object-cover ${shape}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`grid place-items-center font-semibold ${COLORS[user.id % COLORS.length]} ${shape}`}
    >
      {user.email.charAt(0).toUpperCase()}
    </span>
  );
}

import type { ApiIssue } from '../api';
import { formatNumber } from '../format';

const VISIBLE = 50;

/** Причини відмови; у великому файлі їх можуть бути тисячі, тому показуємо перші. */
export function IssueList({ issues }: { issues: ApiIssue[] }) {
  return (
    <>
      <ul className="mt-1.5 grid max-h-72 list-disc gap-1 overflow-y-auto pl-5" tabIndex={0}>
        {issues.slice(0, VISIBLE).map(({ path, message }, index) => (
          <li key={index} className="wrap-anywhere">
            {path && <code className="font-semibold">{path}: </code>}
            {message}
          </li>
        ))}
      </ul>
      {issues.length > VISIBLE && (
        <p className="mt-1.5">
          Показано перші {VISIBLE} з {formatNumber(issues.length)}.
        </p>
      )}
    </>
  );
}

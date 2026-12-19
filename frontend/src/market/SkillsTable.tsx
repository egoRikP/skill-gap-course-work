import { formatNumber } from '../format';
import { ShareBar, SkeletonBar } from './ShareBar';
import type { SkillShare } from './types';

const CELL = 'px-2 py-3 first:pl-4 last:pr-4 sm:px-6 sm:first:pl-6 sm:last:pr-6';

/** Частоти навичок за спаданням; без skills — заглушка завантаження. */
export function SkillsTable({ skills }: { skills?: SkillShare[] }) {
  return (
    <table className="w-full table-fixed text-left text-sm">
      <thead className="border-y border-line bg-canvas text-xs text-muted">
        <tr>
          <th scope="col" className={`${CELL} w-[37%] font-semibold sm:w-[28%]`}>
            Навичка
          </th>
          <th scope="col" aria-sort="descending" className={`${CELL} font-semibold`}>
            Частота згадування
          </th>
          <th scope="col" className={`${CELL} w-[25%] text-right font-semibold sm:w-[20%]`}>
            Вакансій
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {skills
          ? skills.map(({ key, name, share, vacancyCount }) => (
              <tr key={key}>
                <th scope="row" className={`${CELL} font-semibold break-words`}>
                  {name}
                </th>
                <td className={CELL}>
                  <ShareBar share={share} />
                </td>
                <td className={`${CELL} text-right tabular-nums`}>{formatNumber(vacancyCount)}</td>
              </tr>
            ))
          : Array.from({ length: 6 }, (_, index) => (
              <tr key={index} aria-hidden="true" className="h-[45px]">
                <td className={CELL}>
                  <SkeletonBar className="w-2/3" />
                </td>
                <td className={CELL}>
                  <SkeletonBar />
                </td>
                <td className={CELL}>
                  <SkeletonBar className="ml-auto w-1/2" />
                </td>
              </tr>
            ))}
      </tbody>
    </table>
  );
}

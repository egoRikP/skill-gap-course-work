import type { SkillTrends } from './types';

/** Кольори в порядку призначення; четвірку перевірено на розрізнення при дальтонізмі. */
export const SERIES = [
  { line: 'stroke-series-1', fill: 'bg-series-1', ring: 'border-series-1' },
  { line: 'stroke-series-2', fill: 'bg-series-2', ring: 'border-series-2' },
  { line: 'stroke-series-3', fill: 'bg-series-3', ring: 'border-series-3' },
  { line: 'stroke-series-4', fill: 'bg-series-4', ring: 'border-series-4' },
] as const;
export type Series = (typeof SERIES)[number];

const TICKS = [100, 80, 60, 40, 20, 0];

/** Найменша відстань між підписами ліній, % висоти графіка. */
const LABEL_GAP = 7;

interface TrendChartProps {
  data: SkillTrends;
  /** Вигляд лінії кожної навички. */
  series: Map<string, Series>;
}

/**
 * Лінії частот на шкалі 0–100%. Рік без вакансій розриває лінію, рік із малою вибіркою має
 * порожній маркер і пунктир. SVG лише малює лінії: текст у HTML не стискається з шириною.
 */
export function TrendChart({ data: { skills, years, minSampleSize }, series }: TrendChartProps) {
  const x = (index: number) => ((index + 0.5) / years.length) * 100;
  const y = (share: number) => (1 - share) * 100;
  const isSmall = (index: number) => years[index]!.sampleSize < minSampleSize;

  const lines = skills.map((skill, order) => ({
    ...skill,
    style: series.get(skill.key)!,
    points: years.flatMap(({ year, skills: values }, index) => {
      const share = values[order]!.share;
      return share === null ? [] : [{ year, index, share }];
    }),
  }));
  const labels = spreadLabels(
    lines.flatMap(({ key, name, points }) => {
      const last = points.at(-1);
      return last?.index === years.length - 1 ? [{ key, name, top: y(last.share) }] : [];
    }),
  );

  return (
    <div
      role="img"
      aria-label={`Графік частот за роками: ${skills.map(({ name }) => name).join(', ')}. Точні значення — у таблиці нижче.`}
      className="mt-7 flex text-sm text-muted"
    >
      <div className="relative mr-2 h-72 w-10 shrink-0 text-right tabular-nums">
        {TICKS.map((tick) => (
          <span
            key={tick}
            className="absolute right-0 -translate-y-1/2"
            style={{ top: `${100 - tick}%` }}
          >
            {tick}%
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-72">
          {TICKS.map((tick) => (
            <span
              key={tick}
              className={`absolute inset-x-0 border-t ${tick === 0 ? 'border-control' : 'border-line'}`}
              style={{ top: `${100 - tick}%` }}
            />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {lines.flatMap(({ key, style, points }) =>
              points.slice(1).flatMap((point, i) => {
                const previous = points[i]!;
                if (point.index !== previous.index + 1) return [];
                return (
                  <line
                    key={`${key}-${point.year}`}
                    x1={x(previous.index)}
                    y1={y(previous.share)}
                    x2={x(point.index)}
                    y2={y(point.share)}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={2}
                    strokeDasharray={
                      isSmall(previous.index) || isSmall(point.index) ? '5 5' : undefined
                    }
                    className={style.line}
                  />
                );
              }),
            )}
          </svg>
          {lines.flatMap(({ key, style, points }) =>
            points.map(({ year, index, share }) => (
              <span
                key={`${key}-${year}`}
                className={`absolute size-3 -translate-1/2 rounded-full border-2 ${
                  isSmall(index) ? `bg-surface ${style.ring}` : `border-surface ${style.fill}`
                }`}
                style={{ left: `${x(index)}%`, top: `${y(share)}%` }}
              />
            )),
          )}
        </div>
        <div className="mt-3 flex tabular-nums">
          {years.map(({ year, isPartial }) => (
            <span key={year} className="min-w-0 flex-1 text-center">
              {year}
              {isPartial && '*'}
            </span>
          ))}
        </div>
      </div>
      {labels.length > 0 && (
        <div className="relative ml-3 hidden h-72 w-28 shrink-0 text-ink sm:block">
          {labels.map(({ key, name, top }) => (
            <span
              key={key}
              className="absolute inset-x-0 -translate-y-1/2 truncate"
              style={{ top: `${top}%` }}
            >
              {name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Розсуває підписи близьких ліній, не виходячи за межі графіка. */
export function spreadLabels<Label extends { top: number }>(labels: Label[]): Label[] {
  const sorted = [...labels].sort((a, b) => a.top - b.top);
  const tops = sorted.map(({ top }) => top);
  for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i]!, tops[i - 1]! + LABEL_GAP);
  for (let i = tops.length - 1, limit = 100; i >= 0; i--, limit -= LABEL_GAP) {
    tops[i] = Math.min(tops[i]!, limit);
  }
  return sorted.map((label, i) => ({ ...label, top: tops[i]! }));
}

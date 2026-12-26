import { useState } from 'react';
import { Button } from '../components/Button';
import { WarningNotice } from '../components/Notice';
import { ShowAllButton } from '../components/ShowAllButton';
import { LoadError } from '../components/StateBox';
import { formatFrequency, formatList, formatNumber } from '../format';
import { useApi } from '../useApi';
import { LearningIcon, LearningLegend } from './Learning';
import { Bar, SkeletonBar } from './ShareBar';
import { SkillSearch } from './SkillSearch';
import type { SkillCombination, SkillName, SkillSetAnalytics } from './types';

const VISIBLE_COMPANIONS = 8;

interface ExploreSkillsProps {
  skills: SkillName[];
  selected: SkillName[];
  /** Ключі навичок, доступних для навчання у вибраному профілі. */
  learnable: ReadonlySet<string>;
  onChange: (selected: SkillName[]) => void;
  /** Готові набори для початку, доки нічого не вибрано. */
  suggestions?: SkillCombination[];
  /** Запит для вибраного набору; null — рахувати нічого. */
  path: string | null;
}

/** Пошук технологій, частота вибраного набору та супутні технології. */
export function ExploreSkills({
  skills,
  selected,
  learnable,
  onChange,
  suggestions = [],
  path,
}: ExploreSkillsProps) {
  const state = useApi<SkillSetAnalytics>(path);
  const data = path !== null && state.status === 'success' ? state.data : undefined;

  return (
    <>
      <SkillSearch
        skills={skills}
        selected={selected}
        onChange={onChange}
        hint="Виберіть одну або кілька технологій, щоб побачити, як часто їх згадують і що згадують разом із ними."
      />
      {path !== null && (
        <div aria-busy={state.status === 'loading'} className="mt-3">
          {state.status === 'loading' && (
            <div className="grid min-h-24 content-center gap-4 rounded-control border border-line px-4">
              <SkeletonBar className="w-1/3" />
              <SkeletonBar />
            </div>
          )}
          {state.status === 'error' && (
            <LoadError title="Не вдалося порахувати спільні згадки" retry={state.retry} />
          )}
          <div role="status">{data && <Result data={data} selected={selected} />}</div>
        </div>
      )}
      {selected.length === 0 && suggestions.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <h2 className="text-sm font-semibold">Часто згадують разом</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((combination) => {
              const name = combination.skills.map((skill) => skill.name).join(' + ');
              return (
                <li key={name}>
                  <Button
                    variant="secondary"
                    aria-label={`Дослідити ${name}`}
                    onClick={() => onChange(combination.skills)}
                    className="px-3"
                  >
                    {name}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {data && data.vacancyCount > 0 && (
        <Companions key={path} companions={data.companions} learnable={learnable} />
      )}
    </>
  );
}

interface SkillSetProps {
  data: SkillSetAnalytics;
  selected: SkillName[];
}

/** Support набору. */
function Result({ data, selected }: SkillSetProps) {
  const { share, vacancyCount, sampleSize, minSampleSize } = data;
  const isSingle = selected.length === 1;
  if (share === null) return null;
  if (vacancyCount === 0) {
    return (
      <p className="rounded-control border border-line bg-canvas px-4 py-3 text-sm text-muted">
        {isSingle
          ? 'Цю технологію не згадано в жодній вакансії вибірки. Виберіть іншу або змініть фільтри.'
          : 'Ці технології не згадано разом у жодній вакансії вибірки. Приберіть одну з них або змініть фільтри.'}
      </p>
    );
  }
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-4 rounded-control bg-canvas p-4 sm:gap-5 sm:px-5">
        <p className="shrink-0 text-sm text-muted">
          <strong className="block text-3xl font-bold tracking-tight text-primary tabular-nums sm:text-4xl">
            {formatFrequency(share)}
          </strong>
          {isSingle ? 'Частота згадування' : 'Спільна частота'}
        </p>
        <p className="min-w-0 border-l border-line pl-4 text-sm text-muted sm:pl-5">
          <strong className="block text-xl font-bold tracking-tight text-ink tabular-nums sm:text-2xl">
            {formatNumber(vacancyCount)} із {formatNumber(sampleSize)}
          </strong>
          Вакансій, де згадано {formatList(selected.map(({ name }) => name))}
        </p>
      </div>
      {vacancyCount < minSampleSize && (
        <WarningNotice>
          Таких вакансій менше {minSampleSize}, тому частоти супутніх технологій можуть бути
          нестабільними.
        </WarningNotice>
      )}
    </div>
  );
}

/** Confidence кожної супутньої технології поруч із її загальною частотою. */
function Companions({
  companions,
  learnable,
}: Pick<SkillSetAnalytics, 'companions'> & { learnable: ReadonlySet<string> }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const visible = isExpanded ? companions : companions.slice(0, VISIBLE_COMPANIONS);

  return (
    <section aria-labelledby="companions-title" className="mt-6">
      <h2 id="companions-title" className="text-xl font-bold tracking-tight sm:text-2xl">
        Супутні технології
      </h2>
      {companions.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Інших технологій у цих вакансіях не згадано.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            Як часто їх згадують у вакансіях із вибраними технологіями.
          </p>
          {visible.some(({ key }) => learnable.has(key)) && (
            <div className="mt-2">
              <LearningLegend />
            </div>
          )}
          <ol id="companions" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visible.map(({ key, name, confidence, share }) => (
              <li key={key} className="rounded-control border border-line p-3 sm:p-4">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 gap-1.5">
                    <span className="min-w-0 font-semibold break-words">{name}</span>
                    {learnable.has(key) && <LearningIcon />}
                  </span>
                  <span className="text-xl font-bold tracking-tight text-primary tabular-nums sm:text-2xl">
                    {formatFrequency(confidence)}
                  </span>
                </p>
                <Bar share={confidence} className="my-2 h-2" />
                <p className="text-sm text-muted">У загальній вибірці: {formatFrequency(share)}</p>
              </li>
            ))}
          </ol>
          {companions.length > VISIBLE_COMPANIONS && (
            <ShowAllButton
              isExpanded={isExpanded}
              setIsExpanded={setIsExpanded}
              controls="companions"
            />
          )}
        </>
      )}
    </section>
  );
}

import { useParams } from 'react-router';
import type { LearningTopic } from '../career/types';
import { ArticleText } from '../components/ArticleText';
import { BackLink } from '../components/BackLink';
import { Button, ButtonLink } from '../components/Button';
import { NARROW_WRAP } from '../components/Layout';
import { ExternalLink } from '../components/ExternalLink';
import { LevelScale } from '../components/LevelScale';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadError, LoadingState, StateBox } from '../components/StateBox';
import { AttemptError } from '../diagnostics/AttemptError';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { useOpenDiagnostics } from '../diagnostics/useOpenDiagnostics';
import { useApi } from '../useApi';

export function TopicPage() {
  const { key = '' } = useParams();
  return (
    <div className={`${NARROW_WRAP} py-7 sm:py-10`}>
      <Loader key={key} topicKey={key} />
    </div>
  );
}

function Loader({ topicKey }: { topicKey: string }) {
  const state = useApi<{ topic: LearningTopic | null }>(
    `/career/roadmap/topics/${encodeURIComponent(topicKey)}`,
  );

  if (state.status === 'success' && state.data.topic) return <Topic topic={state.data.topic} />;
  return (
    <>
      <title>Навчальна тема — Skill-Gap</title>
      {state.status === 'loading' && <LoadingState />}
      {state.status === 'error' && (
        <LoadError heading="h1" title="Не вдалося завантажити тему" retry={state.retry} />
      )}
      {state.status === 'success' && (
        <StateBox
          icon="search"
          title="Теми немає у вашій дорожній карті"
          message="Матеріали доступні для тем із поточної карти."
          action={<ButtonLink to="/goal">До мого розвитку</ButtonLink>}
        />
      )}
    </>
  );
}

function Topic({ topic }: { topic: LearningTopic }) {
  const openDiagnostics = useOpenDiagnostics();
  const action = useAttemptAction(openDiagnostics);
  const { run, isPending } = action;
  const articles = topic.materials.filter(({ body }) => body !== null);
  const links = topic.materials.filter(({ body }) => body === null);

  return (
    <>
      <title>{`${topic.name} — Skill-Gap`}</title>
      <BackLink to="/goal">Мій розвиток</BackLink>
      <PageHeading title={topic.name} intro={topic.skill} />
      <div className="grid gap-4">
        <Panel
          aria-label="Рівень знань"
          className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="grid gap-2 sm:w-72">
            <LevelScale current={topic.confirmedLevel} required={topic.requiredLevel} />
            <p className="text-sm text-muted">
              {topic.step.status === 'COMPLETED'
                ? 'Вимогу вашої цілі виконано.'
                : 'Рівень змінює лише перевірка знань, а не матеріали чи практика.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <ButtonLink to={`/goal/topics/${topic.key}/practice`}>Практика</ButtonLink>
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => void run('', { topic: topic.key }, openDiagnostics)}
            >
              {topic.confirmedLevel === null ? 'Перевірити знання' : 'Перевірити знання знову'}
            </Button>
          </div>
        </Panel>
        <AttemptError action={action} />

        {topic.materials.length === 0 && (
          <Panel>
            <StateBox
              heading="h2"
              icon="files"
              title="Матеріалів поки немає"
              message="Для цієї теми їх ще не додано."
            />
          </Panel>
        )}
        {articles.map(({ key, title, body, url }) => (
          <Panel key={key} aria-labelledby={`material-${key}`} className="p-5 sm:p-6">
            <h2 id={`material-${key}`} className="mb-3 text-xl font-bold tracking-tight">
              {title}
            </h2>
            <ArticleText>{body!}</ArticleText>
            <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
              Джерело: <ExternalLink url={url}>{new URL(url).hostname}</ExternalLink>
            </p>
          </Panel>
        ))}
        {links.length > 0 && (
          <Panel aria-labelledby="links-title" className="overflow-hidden">
            <h2 id="links-title" className="px-5 py-4 text-lg font-bold tracking-tight sm:px-6">
              Зовнішні матеріали
            </h2>
            <ul className="divide-y divide-line border-t border-line">
              {links.map(({ key, title, url }) => (
                <li key={key} className="px-5 py-4 break-words sm:px-6">
                  <ExternalLink url={url}>{title}</ExternalLink>
                  <p className="text-sm text-muted">{new URL(url).hostname}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {topic.materials.length > 0 && (
          <Panel
            aria-labelledby="after-title"
            className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div>
              <h2 id="after-title" className="text-lg font-bold tracking-tight">
                Опрацювали матеріали?
              </h2>
              <p className="mt-1 text-sm text-muted">Потренуйтеся перед перевіркою знань.</p>
            </div>
            <ButtonLink to={`/goal/topics/${topic.key}/practice`}>Практика</ButtonLink>
          </Panel>
        )}
      </div>
    </>
  );
}

import { useNavigate, useParams } from 'react-router';
import type { LearningTopic } from '../career/types';
import { ArticleText } from '../components/ArticleText';
import { Button, ButtonLink } from '../components/Button';
import { WRAP } from '../components/Layout';
import { LevelScale } from '../components/LevelScale';
import { ErrorNotice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { Panel } from '../components/Panel';
import { LoadingState, StateBox } from '../components/StateBox';
import { useAttemptAction } from '../diagnostics/useAttemptAction';
import { useApi } from '../useApi';

const LINK = 'font-semibold text-primary underline underline-offset-2 hover:text-primary-hover';

export function TopicPage() {
  const { key = '' } = useParams();
  return (
    <div className={`${WRAP} py-7 sm:py-10`}>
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
        <StateBox
          role="alert"
          icon="alert"
          title="Не вдалося завантажити тему"
          message="Перевірте підключення та повторіть спробу."
          action={
            <Button variant="secondary" onClick={state.retry}>
              Спробувати ще раз
            </Button>
          }
        />
      )}
      {state.status === 'success' && (
        <StateBox
          icon="search"
          title="Теми немає у вашій Roadmap"
          message="Матеріали доступні для тем із поточного плану."
          action={<ButtonLink to="/goal/roadmap">До Roadmap</ButtonLink>}
        />
      )}
    </>
  );
}

function Topic({ topic }: { topic: LearningTopic }) {
  const navigate = useNavigate();
  const openDiagnostics = () => void navigate('/goal/diagnostics');
  const { run, isPending, error } = useAttemptAction(openDiagnostics);
  const articles = topic.materials.filter(({ body }) => body !== null);
  const links = topic.materials.filter(({ body }) => body === null);

  return (
    <>
      <title>{`${topic.name} — Skill-Gap`}</title>
      <PageHeading title={topic.name} intro={topic.skill} />
      <div className="grid max-w-3xl gap-4">
        <Panel
          aria-label="Рівень знань"
          className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="grid gap-2 sm:w-72">
            <LevelScale current={topic.confirmedLevel} required={topic.requiredLevel} />
            <p className="text-sm text-muted">
              {topic.step.status === 'COMPLETED'
                ? 'Вимогу вашої цілі виконано.'
                : 'Рівень змінює лише діагностика, а не читання матеріалів.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => void run('', { topic: topic.key }, openDiagnostics)}
            >
              {topic.confirmedLevel === null ? 'Почати діагностику' : 'Перевірити знову'}
            </Button>
            <ButtonLink to="/goal/roadmap" variant="secondary">
              До Roadmap
            </ButtonLink>
          </div>
        </Panel>
        {error && <ErrorNotice>{error}</ErrorNotice>}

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
      </div>
    </>
  );
}

function ExternalLink({ url, children }: { url: string; children: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className={LINK}>
      {children}
      <span className="sr-only"> (відкриється в новій вкладці)</span>
    </a>
  );
}

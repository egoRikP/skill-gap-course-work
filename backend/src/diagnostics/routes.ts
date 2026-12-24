import { Router } from 'express';
import type { AppDeps } from '../app.js';
import { currentUser, requireUser } from '../auth/middleware.js';
import { parseInput } from '../http.js';
import { z } from '../validation.js';
import {
  abortAttempt,
  answerQuestion,
  findActiveAttempt,
  restartAttempt,
  startAttempt,
} from './attempts.js';
import {
  answerStartQuestion,
  beginStartCheck,
  finishStartCheck,
  readStartCheck,
  skipStartTopic,
} from './start-checks.js';

const id = z.int32().positive();
const paramsSchema = z.object({ id: z.coerce.number().pipe(id) });
const startSchema = z.strictObject({ topic: z.string().min(1) });
/** Порожній selected — «Не знаю». */
const answerSchema = z.strictObject({ questionId: id, selected: z.array(z.string()) });

const beginStartSchema = z.strictObject({ notStudied: z.array(z.string()) });
const skipSchema = z.strictObject({ questionId: id });

export function diagnosticRoutes({ prisma, jwtSecret }: AppDeps): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(requireUser({ jwtSecret }));

  router.get('/attempts/active', async (_req, res) => {
    res.json({ attempt: await findActiveAttempt(prisma, currentUser(res).id) });
  });

  router.post('/attempts', async (req, res) => {
    const { topic } = parseInput(startSchema, req.body);
    res.json({ attempt: await startAttempt(prisma, currentUser(res).id, topic) });
  });

  router.post('/attempts/:id/answers', async (req, res) => {
    const { id: attemptId } = parseInput(paramsSchema, req.params);
    const answer = parseInput(answerSchema, req.body);
    res.json({ attempt: await answerQuestion(prisma, currentUser(res).id, attemptId, answer) });
  });

  router.post('/attempts/:id/abort', async (req, res) => {
    const { id: attemptId } = parseInput(paramsSchema, req.params);
    res.json({ attempt: await abortAttempt(prisma, currentUser(res).id, attemptId) });
  });

  router.post('/attempts/:id/restart', async (req, res) => {
    const { id: attemptId } = parseInput(paramsSchema, req.params);
    res.json({ attempt: await restartAttempt(prisma, currentUser(res).id, attemptId) });
  });

  router.get('/start-check', async (_req, res) => {
    res.json({ startCheck: await readStartCheck(prisma, currentUser(res).id) });
  });

  router.post('/start-check', async (req, res) => {
    const { notStudied } = parseInput(beginStartSchema, req.body);
    res.json({ startCheck: await beginStartCheck(prisma, currentUser(res).id, notStudied) });
  });

  router.post('/start-check/answers', async (req, res) => {
    const answer = parseInput(answerSchema, req.body);
    res.json({ startCheck: await answerStartQuestion(prisma, currentUser(res).id, answer) });
  });

  router.post('/start-check/skip', async (req, res) => {
    const { questionId } = parseInput(skipSchema, req.body);
    res.json({ startCheck: await skipStartTopic(prisma, currentUser(res).id, questionId) });
  });

  router.post('/start-check/finish', async (_req, res) => {
    res.json({ startCheck: await finishStartCheck(prisma, currentUser(res).id) });
  });

  return router;
}

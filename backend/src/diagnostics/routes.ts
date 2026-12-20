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

const id = z.int32().positive();
const paramsSchema = z.object({ id: z.coerce.number().pipe(id) });
const startSchema = z.strictObject({ topic: z.string().min(1) });
/** Порожній selected — «Не знаю». */
const answerSchema = z.strictObject({ questionId: id, selected: z.array(z.string()) });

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

  return router;
}

import { Router } from 'express';
import type { AppDeps } from '../app.js';
import { currentUser, requireUser } from '../auth/middleware.js';
import { Level } from '../generated/prisma/enums.js';
import { HttpError, parseInput } from '../http.js';
import { z } from '../validation.js';
import { findCurrentGoal, listCareerProfiles, selectGoal } from './goals.js';

const goalSchema = z.strictObject({ profession: z.string().min(1), level: z.enum(Level) });

export function careerRoutes({ prisma }: AppDeps): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(requireUser(prisma));

  router.get('/profiles', async (_req, res) => {
    res.json({ profiles: await listCareerProfiles(prisma) });
  });

  router.get('/goal', async (_req, res) => {
    res.json({ goal: await findCurrentGoal(prisma, currentUser(res).id) });
  });

  router.put('/goal', async (req, res) => {
    const goal = await selectGoal(prisma, currentUser(res).id, parseInput(goalSchema, req.body));
    if (!goal) throw new HttpError(404, 'PROFILE_NOT_FOUND', 'Цей профіль недоступний для вибору');
    res.json({ goal });
  });

  return router;
}

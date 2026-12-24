import { Router } from 'express';
import type { AppDeps } from '../app.js';
import { currentUser, requireUser } from '../auth/middleware.js';
import { Level } from '../generated/prisma/enums.js';
import { HttpError, parseInput } from '../http.js';
import { checkPractice, findPractice } from '../learning/practice.js';
import { findLearningTopic } from '../learning/topics.js';
import { findRoadmap, generateRoadmap } from '../roadmap/roadmaps.js';
import { loadSkillGap } from '../skill-gap/load-skill-gap.js';
import { z } from '../validation.js';
import { findCurrentGoal, listCareerProfiles, listPreviousGoals, selectGoal } from './goals.js';

const goalSchema = z.strictObject({ profession: z.string().min(1), level: z.enum(Level) });
/** Порожній selected — питання пропущено. */
const practiceSchema = z.strictObject({
  revision: z.string(),
  answers: z.array(z.strictObject({ questionId: z.int(), selected: z.array(z.string()) })),
});

export function careerRoutes({ prisma, jwtSecret }: AppDeps): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(requireUser({ jwtSecret }));

  router.get('/profiles', async (_req, res) => {
    res.json({ profiles: await listCareerProfiles(prisma) });
  });

  router.get('/goal', async (_req, res) => {
    res.json({ goal: await findCurrentGoal(prisma, currentUser(res).id) });
  });

  router.get('/goals/previous', async (_req, res) => {
    res.json({ goals: await listPreviousGoals(prisma, currentUser(res).id) });
  });

  router.put('/goal', async (req, res) => {
    const goal = await selectGoal(prisma, currentUser(res).id, parseInput(goalSchema, req.body));
    if (!goal) throw new HttpError(404, 'PROFILE_NOT_FOUND', 'Цей профіль недоступний для вибору');
    res.json({ goal });
  });

  router.get('/skill-gap', async (_req, res) => {
    const skillGap = await loadSkillGap(prisma, currentUser(res).id);
    res.json({
      skillGap: skillGap && {
        ...skillGap,
        // За спаданням пріоритету; рівні пріоритети лишаються в порядку ID.
        topics: skillGap.topics
          .toSorted((a, b) => b.priority - a.priority)
          .map(
            ({
              key,
              name,
              skill,
              skillKey,
              requiredLevel,
              confirmedLevel,
              gap,
              priority,
              potential,
            }) => ({
              key,
              name,
              skill,
              skillKey,
              requiredLevel,
              confirmedLevel,
              gap,
              priority,
              potential,
            }),
          ),
      },
    });
  });

  router.get('/roadmap', async (_req, res) => {
    res.json({ roadmap: await findRoadmap(prisma, currentUser(res).id) });
  });

  router.post('/roadmap', async (_req, res) => {
    res.json({ roadmap: await generateRoadmap(prisma, currentUser(res).id) });
  });

  router.get('/roadmap/topics/:key', async (req, res) => {
    res.json({ topic: await findLearningTopic(prisma, currentUser(res).id, req.params.key) });
  });

  router.get('/roadmap/topics/:key/practice', async (req, res) => {
    res.json({ practice: await findPractice(prisma, currentUser(res).id, req.params.key) });
  });

  router.post('/roadmap/topics/:key/practice', async (req, res) => {
    const { revision, answers } = parseInput(practiceSchema, req.body);
    res.json({
      result: await checkPractice(prisma, currentUser(res).id, req.params.key, revision, answers),
    });
  });

  return router;
}

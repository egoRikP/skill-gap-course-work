import { Router } from 'express';
import type { AppDeps } from '../app.js';
import { Level } from '../generated/prisma/enums.js';
import { HttpError, parseInput } from '../http.js';
import { z } from '../validation.js';
import { getMarketAnalytics, getSkillSetAnalytics, listProfessions } from './analytics.js';

const analyticsQuery = z.object({
  profession: z.string().min(1),
  level: z.enum(Level),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

const combinationsQuery = analyticsQuery.extend({
  /** Ключі навичок через кому; повтори відкидаємо. */
  skills: z
    .string()
    .transform((value) => [...new Set(value.split(',').filter(Boolean))])
    .pipe(z.array(z.string()).min(1)),
});

const professionNotFound = () =>
  new HttpError(404, 'PROFESSION_NOT_FOUND', 'Професію не знайдено');

/** Публічна аналітика: авторизація не потрібна. */
export function marketRoutes({ prisma }: AppDeps): Router {
  const router = Router();

  router.get('/professions', async (_req, res) => {
    res.json({ professions: await listProfessions(prisma) });
  });

  router.get('/analytics', async (req, res) => {
    const analytics = await getMarketAnalytics(prisma, parseInput(analyticsQuery, req.query));
    if (!analytics) throw professionNotFound();
    res.json(analytics);
  });

  router.get('/combinations', async (req, res) => {
    const result = await getSkillSetAnalytics(prisma, parseInput(combinationsQuery, req.query));
    if (result === 'UNKNOWN_PROFESSION') throw professionNotFound();
    if (result === 'UNKNOWN_SKILL') {
      throw new HttpError(404, 'SKILL_NOT_FOUND', 'Навичку не знайдено');
    }
    res.json(result);
  });

  return router;
}

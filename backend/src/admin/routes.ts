import express, { Router, type Request } from 'express';
import type { AppDeps } from '../app.js';
import { requireAdmin } from '../auth/middleware.js';
import { PublishError, publishProfile } from '../content/publish-profile.js';
import { Level } from '../generated/prisma/enums.js';
import { HttpError, parseInput } from '../http.js';
import { ImportError } from '../import/errors.js';
import { importContent } from '../import/import-content.js';
import { importVacancies } from '../import/import-vacancies.js';
import { parseJson } from '../import/schemas.js';
import { MIN_SAMPLE_SIZE } from '../market/skill-weights.js';
import { z } from '../validation.js';
import { listProfiles } from './profiles.js';

/** Таке саме обмеження перевіряє сторінка імпорту до надсилання. */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const publishSchema = z.object({ profession: z.string().min(1), level: z.enum(Level) });

/** Права перевіряємо до читання тіла, тому файл від стороннього не обробляється. */
export function adminRoutes({ prisma, jwtSecret }: AppDeps): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAdmin({ prisma, jwtSecret }));

  const readFile = express.text({ type: 'application/json', limit: MAX_FILE_SIZE });
  const profiles = async () => ({
    profiles: await listProfiles(prisma),
    minSampleSize: MIN_SAMPLE_SIZE,
  });

  router.post('/import/content', readFile, async (req, res) => {
    res.json({ result: await runImport(req, (input) => importContent(prisma, input)) });
  });

  router.post('/import/vacancies', readFile, async (req, res) => {
    res.json({ result: await runImport(req, (input) => importVacancies(prisma, input)) });
  });

  router.get('/profiles', async (_req, res) => {
    res.json(await profiles());
  });

  router.post('/profiles/publish', express.json(), async (req, res) => {
    const target = parseInput(publishSchema, req.body);
    try {
      await publishProfile(prisma, target);
    } catch (error) {
      if (!(error instanceof PublishError)) throw error;
      const issues = error.issues.map((message) => ({ path: '', message }));
      throw new HttpError(409, 'PROFILE_NOT_READY', error.message, issues);
    }
    res.json(await profiles());
  });

  return router;
}

async function runImport<T>(req: Request, action: (input: unknown) => Promise<T>): Promise<T> {
  // Тіло іншого типу express.text не читає.
  if (typeof req.body !== 'string') {
    throw new HttpError(415, 'UNSUPPORTED_FILE', 'Потрібен файл JSON');
  }
  try {
    return await action(parseJson(req.body));
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
    throw new HttpError(422, 'IMPORT_REJECTED', error.message, error.issues);
  }
}

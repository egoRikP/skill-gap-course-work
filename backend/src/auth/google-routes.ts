import { Router, type Request, type Response } from 'express';
import type { AppDeps } from '../app.js';
import { HttpError, parseInput } from '../http.js';
import { z } from '../validation.js';
import { readRefreshToken } from './cookie.js';
import { finishFlow, startFlow } from './google-flow.js';
import { createGoogleClient, type GoogleAccount } from './google.js';
import { currentUser, requireUser } from './middleware.js';
import { findRefreshUserId } from './refresh-tokens.js';
import { findOrCreateGoogleUser, linkGoogle } from './users.js';

/** Лише сторінка застосунку: адреса на зразок //evil.example веде на інший сайт. */
const isLocalPath = (path: string) => {
  const base = 'http://localhost';
  return path.startsWith('/') && URL.canParse(path, base) && new URL(path, base).origin === base;
};
const loginSchema = z.strictObject({
  from: z.string().max(500).refine(isLocalPath).default('/goal'),
});

/** Результат показує сторінка за параметром google; ці коди відомі frontend. */
type Failure = 'cancelled' | 'email-taken' | 'account-taken' | 'failed';

export function googleRoutes(
  deps: AppDeps,
  startLogin: (req: Request, res: Response, userId: number) => Promise<void>,
): Router {
  const { prisma } = deps;
  const router = Router();
  const google = deps.google && createGoogleClient(deps.google);

  router.get('/', (_req, res) => {
    res.json({ available: Boolean(google) });
  });

  router.get('/link', requireUser(deps), async (_req, res) => {
    const { id } = currentUser(res);
    const user = await prisma.user.findUnique({ where: { id }, select: { googleId: true } });
    res.json({ available: Boolean(google), linked: Boolean(user?.googleId) });
  });

  if (!google) {
    router.use(() => {
      throw new HttpError(404, 'GOOGLE_UNAVAILABLE', 'Вхід через Google не налаштовано');
    });
    return router;
  }

  async function start(req: Request, res: Response, target: { from: string; linkUserId?: number }) {
    // Origin уже перевірено: це адреса, з якої відкрито застосунок, туди Google і поверне.
    const redirectUri = `${req.get('origin')}/api/auth/google/callback`;
    const flow = await startFlow(res, deps, { ...target, redirectUri });
    return google!.authorizationUrl(flow);
  }

  router.post('/login', async (req, res) => {
    res.json({ url: await start(req, res, parseInput(loginSchema, req.body ?? {})) });
  });

  router.post('/link', requireUser(deps), async (req, res) => {
    const target = { from: '/profile', linkUserId: currentUser(res).id };
    res.json({ url: await start(req, res, target) });
  });

  /** Сюди повертає Google. Це перехід браузера, тому відповідь — сторінка, а не JSON. */
  router.get('/callback', async (req, res) => {
    const flow = await finishFlow(req, res, deps);
    const page = flow?.linkUserId === undefined ? '/login' : '/profile';
    const fail = (reason: Failure) => res.redirect(303, `${page}?google=${reason}`);

    const { state, code, error } = req.query;
    if (!flow || state !== flow.state) return fail('failed');
    if (error === 'access_denied') return fail('cancelled');
    if (typeof code !== 'string') return fail('failed');

    let account: GoogleAccount;
    try {
      account = await google.fetchAccount({ ...flow, code });
    } catch (cause) {
      console.error('Вхід через Google:', cause instanceof Error ? cause.message : cause);
      return fail('failed');
    }

    if (flow.linkUserId !== undefined) {
      // Поки була відкрита сторінка Google, користувач міг вийти або змінити акаунт.
      const token = readRefreshToken(req);
      const userId = token && (await findRefreshUserId(prisma, token));
      if (userId !== flow.linkUserId) return fail('failed');
      if (!(await linkGoogle(prisma, userId, account.id))) return fail('account-taken');
      return res.redirect(303, '/profile?google=linked');
    }

    const user = await findOrCreateGoogleUser(prisma, account);
    if (!user) return fail('email-taken');
    await startLogin(req, res, user.id);
    res.redirect(303, flow.from);
  });

  return router;
}

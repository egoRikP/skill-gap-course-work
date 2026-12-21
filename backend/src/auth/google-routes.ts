import { Router, type Request, type Response } from 'express';
import type { AppDeps } from '../app.js';
import { HttpError, parseInput } from '../http.js';
import { z } from '../validation.js';
import { readRefreshToken } from './cookie.js';
import { finishFlow, startFlow, type GoogleFlow } from './google-flow.js';
import { GoogleSignups } from './google-signup.js';
import { createGoogleClient, type GoogleAccount } from './google.js';
import { currentUser, requireUser, unauthenticated } from './middleware.js';
import { findRefreshUserId } from './refresh-tokens.js';
import {
  confirmSchema,
  linkGoogle,
  resolveGoogleUser,
  unlinkGoogle,
  type AuthUser,
  type LinkResult,
} from './users.js';

/** Лише сторінка застосунку: адреса на зразок //evil.example веде на інший сайт. */
const isLocalPath = (path: string) => {
  const base = 'http://localhost';
  return path.startsWith('/') && URL.canParse(path, base) && new URL(path, base).origin === base;
};
const startSchema = z.strictObject({
  from: z.string().max(500).refine(isLocalPath).default('/goal'),
});

/** Результат показує сторінка за параметром google; ці коди відомі frontend. */
type Outcome = 'cancelled' | 'confirm' | 'email-taken' | 'failed' | LinkResult;

const PAGES = { login: '/login', register: '/register', link: '/profile' } as const;

interface AuthActions {
  startLogin: (req: Request, res: Response, userId: number) => Promise<void>;
  checkPassword: (
    req: Request,
    input: { email: string; password: string },
  ) => Promise<AuthUser | null>;
}

export function googleRoutes(
  deps: AppDeps,
  { startLogin, checkPassword }: AuthActions,
): Router {
  const { prisma } = deps;
  const router = Router();
  const google = deps.google && createGoogleClient(deps.google);
  const signups = new GoogleSignups(deps.appOrigin);

  router.get('/', (_req, res) => {
    res.json({ available: Boolean(google) });
  });

  router.get('/link', requireUser(deps), async (_req, res) => {
    const user = await findLoginMethods(currentUser(res).id);
    res.json({
      available: Boolean(google),
      linked: user.googleId !== null,
      email: user.googleEmail,
      hasPassword: user.passwordHash !== null,
    });
  });

  if (!google) {
    router.use(() => {
      throw new HttpError(404, 'GOOGLE_UNAVAILABLE', 'Вхід через Google не налаштовано');
    });
    return router;
  }

  async function findLoginMethods(id: number) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw unauthenticated();
    return user;
  }

  /** Повторна автентифікація: відкритої сесії замало, щоб змінити способи входу. */
  async function confirmPassword(req: Request, email: string) {
    const { password } = parseInput(confirmSchema, req.body);
    if (!(await checkPassword(req, { email, password }))) {
      throw new HttpError(403, 'INVALID_PASSWORD', 'Неправильний пароль');
    }
  }

  async function start(
    req: Request,
    res: Response,
    target: Pick<GoogleFlow, 'intent' | 'from' | 'linkUserId'>,
  ) {
    // Новий вибір акаунта скасовує попереднє непідтверджене створення.
    signups.take(req, res);
    // Origin уже перевірено: це адреса, з якої відкрито застосунок, туди Google і поверне.
    const redirectUri = `${req.get('origin')}/api/auth/google/callback`;
    const flow = await startFlow(res, deps, { ...target, redirectUri });
    return google!.authorizationUrl(flow);
  }

  for (const intent of ['login', 'register'] as const) {
    router.post(`/${intent}`, async (req, res) => {
      const { from } = parseInput(startSchema, req.body ?? {});
      res.json({ url: await start(req, res, { intent, from }) });
    });
  }

  router.post('/link', requireUser(deps), async (req, res) => {
    const { id, email, googleId } = await findLoginMethods(currentUser(res).id);
    if (googleId) {
      throw new HttpError(409, 'GOOGLE_ALREADY_LINKED', 'До профілю вже підключено Google');
    }
    await confirmPassword(req, email);
    res.json({ url: await start(req, res, { intent: 'link', from: PAGES.link, linkUserId: id }) });
  });

  router.post('/unlink', requireUser(deps), async (req, res) => {
    const { id, email, passwordHash } = await findLoginMethods(currentUser(res).id);
    const lastMethod = () =>
      new HttpError(409, 'LAST_LOGIN_METHOD', 'Google — єдиний спосіб входу до цього профілю');
    if (!passwordHash) throw lastMethod();
    await confirmPassword(req, email);
    if (!(await unlinkGoogle(prisma, id))) throw lastMethod();
    res.status(204).end();
  });

  /** Акаунт Google без профілю, що чекає згоди на реєстрацію. */
  router.get('/signup', (req, res) => {
    const signup = signups.find(req);
    res.json({ signup: signup && { email: signup.account.email, from: signup.from } });
  });

  router.post('/signup', async (req, res) => {
    const signup = signups.take(req, res);
    if (!signup) {
      throw new HttpError(
        410,
        'SIGNUP_EXPIRED',
        'Час на підтвердження минув. Почніть вхід через Google ще раз.',
      );
    }
    const user = await resolveGoogleUser(prisma, signup.account, { create: true });
    if (typeof user === 'string') {
      throw new HttpError(409, 'EMAIL_TAKEN', 'Цю пошту вже використовує інший профіль');
    }
    await startLogin(req, res, user.id);
    res.status(201).json({ from: signup.from });
  });

  router.post('/signup/cancel', (req, res) => {
    signups.take(req, res);
    res.status(204).end();
  });

  /** Сюди повертає Google. Це перехід браузера, тому відповідь — сторінка, а не JSON. */
  router.get('/callback', async (req, res) => {
    const flow = await finishFlow(req, res, deps);
    const finish = (outcome: Outcome, page: string = PAGES[flow?.intent ?? 'login']) =>
      res.redirect(303, `${page}?google=${outcome}`);

    const { state, code, error } = req.query;
    if (!flow || state !== flow.state) return finish('failed');
    if (error === 'access_denied') return finish('cancelled');
    if (typeof code !== 'string') return finish('failed');

    let account: GoogleAccount;
    try {
      account = await google.fetchAccount({ ...flow, code });
    } catch (cause) {
      console.error('Вхід через Google:', cause instanceof Error ? cause.message : cause);
      return finish('failed');
    }

    if (flow.intent === 'link') {
      // Поки була відкрита сторінка Google, користувач міг вийти або змінити акаунт.
      const token = readRefreshToken(req);
      const userId = token && (await findRefreshUserId(prisma, token));
      if (!userId || userId !== flow.linkUserId) return finish('failed');
      return finish(await linkGoogle(prisma, userId, account));
    }

    const user = await resolveGoogleUser(prisma, account, { create: flow.intent === 'register' });
    if (user === 'missing') {
      signups.save(res, { account, from: flow.from });
      return finish('confirm', PAGES.login);
    }
    // На сторінці входу одразу можна увійти до наявного профілю.
    if (user === 'email-taken') return finish('email-taken', PAGES.login);
    await startLogin(req, res, user.id);
    res.redirect(303, flow.from);
  });

  return router;
}

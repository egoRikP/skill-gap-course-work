import { Router, type Request, type Response } from 'express';
import type { AppDeps } from '../app.js';
import type { Prisma } from '../generated/prisma/client.js';
import { HttpError, parseInput } from '../http.js';
import { issueAccessToken } from './access-token.js';
import { clearAuthCookies, readRefreshToken, setAuthCookies } from './cookie.js';
import { googleRoutes } from './google-routes.js';
import { LoginLimit } from './login-limit.js';
import { currentUser, requireUser, unauthenticated } from './middleware.js';
import {
  revokeRefreshFamily,
  rotateRefreshToken,
  startRefreshFamily,
  type RefreshToken,
} from './refresh-tokens.js';
import { authenticate, createUser, findUser, loginSchema, registerSchema } from './users.js';

export function authRoutes(deps: AppDeps): Router {
  const { prisma, appOrigin, jwtSecret } = deps;
  const router = Router();
  const loginLimit = new LoginLimit();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  /** Новий вхід завжди починає нову родину токенів, а попередній вхід браузера завершується. */
  async function replaceLogin(tx: Prisma.TransactionClient, req: Request, userId: number) {
    const previous = readRefreshToken(req);
    if (previous) await revokeRefreshFamily(tx, previous);
    return startRefreshFamily(tx, userId);
  }

  async function signIn(res: Response, userId: number, refresh: RefreshToken) {
    const access = await issueAccessToken(jwtSecret, userId);
    setAuthCookies(res, { access, refresh }, appOrigin);
  }

  async function startLogin(req: Request, res: Response, userId: number) {
    await signIn(res, userId, await prisma.$transaction((tx) => replaceLogin(tx, req, userId)));
  }

  /** Перевіряє пароль з обмеженням спроб; null — пароль неправильний. */
  async function checkPassword(req: Request, input: { email: string; password: string }) {
    const limitKey = `${req.ip} ${input.email}`;
    if (!loginLimit.allow(limitKey)) {
      throw new HttpError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Забагато спроб входу. Спробуйте ще раз через 15 хвилин.',
      );
    }
    const user = await authenticate(prisma, input);
    if (user) loginLimit.reset(limitKey);
    return user;
  }

  router.use('/google', googleRoutes(deps, { startLogin, checkPassword }));

  router.post('/register', async (req, res) => {
    const input = parseInput(registerSchema, req.body);
    // Без токена не лишаємо й акаунта, щоб невдалу реєстрацію можна було повторити.
    const { user, refresh } = await prisma.$transaction(async (tx) => {
      const user = await createUser(tx, input, 'USER');
      if (!user) throw new HttpError(409, 'EMAIL_TAKEN', 'Цю електронну пошту вже зареєстровано');
      return { user, refresh: await replaceLogin(tx, req, user.id) };
    });
    await signIn(res, user.id, refresh);
    res.status(201).json({ user });
  });

  router.post('/login', async (req, res) => {
    const input = parseInput(loginSchema, req.body);
    const user = await checkPassword(req, input);
    if (!user) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Неправильна електронна пошта або пароль');
    await startLogin(req, res, user.id);
    res.json({ user });
  });

  router.post('/refresh', async (req, res) => {
    const token = readRefreshToken(req);
    const rotation = token ? await rotateRefreshToken(prisma, token) : null;
    if (rotation?.status === 'conflict') {
      throw new HttpError(409, 'ALREADY_REFRESHED', 'Вхід щойно оновлено');
    }
    if (rotation?.status !== 'rotated') {
      clearAuthCookies(res, appOrigin);
      throw unauthenticated();
    }
    await signIn(res, rotation.userId, rotation.refresh);
    res.status(204).end();
  });

  router.post('/logout', async (req, res) => {
    const token = readRefreshToken(req);
    if (token) await prisma.$transaction((tx) => revokeRefreshFamily(tx, token));
    clearAuthCookies(res, appOrigin);
    res.status(204).end();
  });

  router.get('/me', requireUser({ jwtSecret }), async (_req, res) => {
    const user = await findUser(prisma, currentUser(res).id);
    if (!user) throw unauthenticated();
    res.json({ user });
  });

  return router;
}

import { Router, type Request, type Response } from 'express';
import type { AppDeps } from '../app.js';
import { HttpError, parseInput } from '../http.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './cookie.js';
import { currentUser, requireUser } from './middleware.js';
import { createSession, deleteSession } from './sessions.js';
import { authenticate, createUser, loginSchema, registerSchema, type AuthUser } from './users.js';

export function authRoutes({ prisma, appOrigin }: AppDeps): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  /** Новий вхід завжди отримує новий токен, а попередня сесія браузера завершується. */
  async function startSession(req: Request, res: Response, user: AuthUser) {
    const previous = readSessionToken(req);
    if (previous) await deleteSession(prisma, previous);
    setSessionCookie(res, await createSession(prisma, user.id), appOrigin);
  }

  router.post('/register', async (req, res) => {
    const user = await createUser(prisma, parseInput(registerSchema, req.body), 'USER');
    if (!user) throw new HttpError(409, 'EMAIL_TAKEN', 'Цей email уже зареєстровано');
    await startSession(req, res, user);
    res.status(201).json({ user });
  });

  router.post('/login', async (req, res) => {
    const user = await authenticate(prisma, parseInput(loginSchema, req.body));
    if (!user) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Неправильний email або пароль');
    await startSession(req, res, user);
    res.json({ user });
  });

  router.post('/logout', async (req, res) => {
    const token = readSessionToken(req);
    if (token) await deleteSession(prisma, token);
    clearSessionCookie(res, appOrigin);
    res.status(204).end();
  });

  router.get('/me', requireUser(prisma), (_req, res) => {
    res.json({ user: currentUser(res) });
  });

  return router;
}

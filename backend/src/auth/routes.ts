import { Router, type Request } from 'express';
import type { AppDeps } from '../app.js';
import type { Prisma } from '../generated/prisma/client.js';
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
  async function replaceSession(tx: Prisma.TransactionClient, req: Request, user: AuthUser) {
    const previous = readSessionToken(req);
    if (previous) await deleteSession(tx, previous);
    return createSession(tx, user.id);
  }

  router.post('/register', async (req, res) => {
    const input = parseInput(registerSchema, req.body);
    // Без сесії не лишаємо й акаунта, щоб невдалу реєстрацію можна було повторити.
    const { user, token } = await prisma.$transaction(async (tx) => {
      const user = await createUser(tx, input, 'USER');
      if (!user) throw new HttpError(409, 'EMAIL_TAKEN', 'Цей email уже зареєстровано');
      return { user, token: await replaceSession(tx, req, user) };
    });
    setSessionCookie(res, token, appOrigin);
    res.status(201).json({ user });
  });

  router.post('/login', async (req, res) => {
    const user = await authenticate(prisma, parseInput(loginSchema, req.body));
    if (!user) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Неправильний email або пароль');
    const token = await prisma.$transaction((tx) => replaceSession(tx, req, user));
    setSessionCookie(res, token, appOrigin);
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

import { Router, type Request } from 'express';
import type { AppDeps } from '../app.js';
import type { Prisma } from '../generated/prisma/client.js';
import { HttpError, parseInput } from '../http.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './cookie.js';
import { LoginLimit } from './login-limit.js';
import { currentUser, requireUser } from './middleware.js';
import { createSession, deleteSession } from './sessions.js';
import { authenticate, createUser, loginSchema, registerSchema, type AuthUser } from './users.js';

export function authRoutes({ prisma, appOrigin }: AppDeps): Router {
  const router = Router();
  const loginLimit = new LoginLimit();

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
    const input = parseInput(loginSchema, req.body);
    const limitKey = `${req.ip} ${input.email}`;
    if (!loginLimit.allow(limitKey)) {
      throw new HttpError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Забагато спроб входу. Спробуйте ще раз через 15 хвилин.',
      );
    }
    const user = await authenticate(prisma, input);
    if (!user) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Неправильний email або пароль');
    loginLimit.reset(limitKey);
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

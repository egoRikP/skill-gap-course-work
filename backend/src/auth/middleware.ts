import type { Request, RequestHandler, Response } from 'express';
import type { AppDeps } from '../app.js';
import { HttpError } from '../http.js';
import { verifyAccessToken } from './access-token.js';
import { readAccessToken } from './cookie.js';
import { findUser } from './users.js';

export const unauthenticated = () => new HttpError(401, 'UNAUTHENTICATED', 'Потрібно увійти');

/** Пропускає лише запити з чинним access-токеном; далі доступний currentUser(res). */
export function requireUser({ jwtSecret }: Pick<AppDeps, 'jwtSecret'>): RequestHandler {
  return async (req, res, next) => {
    res.locals.user = { id: await authenticateRequest(jwtSecret, req) };
    next();
  };
}

/** Роль щоразу читається з БД, а не з токена: зміна прав діє одразу. */
export function requireAdmin({
  prisma,
  jwtSecret,
}: Pick<AppDeps, 'prisma' | 'jwtSecret'>): RequestHandler {
  return async (req, res, next) => {
    const user = await findUser(prisma, await authenticateRequest(jwtSecret, req));
    if (!user) throw unauthenticated();
    if (user.role !== 'ADMIN') throw new HttpError(403, 'FORBIDDEN', 'Недостатньо прав');
    res.locals.user = { id: user.id };
    next();
  };
}

async function authenticateRequest(jwtSecret: string, req: Request): Promise<number> {
  const token = readAccessToken(req);
  const userId = token ? await verifyAccessToken(jwtSecret, token) : null;
  if (userId === null) throw unauthenticated();
  return userId;
}

export function currentUser(res: Response): { id: number } {
  const user = res.locals.user as { id: number } | undefined;
  if (!user) throw new Error('currentUser викликано без requireUser');
  return user;
}

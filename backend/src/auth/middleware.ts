import type { Request, RequestHandler, Response } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { HttpError } from '../http.js';
import { readSessionToken } from './cookie.js';
import { findSessionUser } from './sessions.js';
import type { AuthUser } from './users.js';

/** Пропускає лише користувачів із чинною сесією; далі доступний currentUser(res). */
export function requireUser(prisma: PrismaClient): RequestHandler {
  return async (req, res, next) => {
    res.locals.user = await authenticateRequest(prisma, req);
    next();
  };
}

/** Роль щоразу читається з БД разом із сесією, а не зберігається в cookie. */
export function requireAdmin(prisma: PrismaClient): RequestHandler {
  return async (req, res, next) => {
    const user = await authenticateRequest(prisma, req);
    if (user.role !== 'ADMIN') throw new HttpError(403, 'FORBIDDEN', 'Недостатньо прав');
    res.locals.user = user;
    next();
  };
}

async function authenticateRequest(prisma: PrismaClient, req: Request): Promise<AuthUser> {
  const token = readSessionToken(req);
  const user = token ? await findSessionUser(prisma, token) : null;
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Потрібно увійти');
  return user;
}

export function currentUser(res: Response): AuthUser {
  const user = res.locals.user as AuthUser | undefined;
  if (!user) throw new Error('currentUser викликано без requireUser');
  return user;
}

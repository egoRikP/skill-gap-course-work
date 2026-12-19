import { createHash, randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { authUserSelect, type AuthUser } from './users.js';

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Повертає токен для cookie; у БД лишається тільки його хеш. */
export async function createSession(
  prisma: Prisma.TransactionClient,
  userId: number,
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
  await prisma.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt: new Date(now + SESSION_TTL_MS) },
  });
  return token;
}

export async function findSessionUser(
  prisma: PrismaClient,
  token: string,
): Promise<AuthUser | null> {
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
    select: { user: { select: authUserSelect } },
  });
  return session?.user ?? null;
}

export async function deleteSession(
  prisma: Prisma.TransactionClient,
  token: string,
): Promise<void> {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

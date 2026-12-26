import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { lockUser } from './users.js';

/** Відлік іде від входу: оновлення токена цього строку не подовжує. */
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Стільки ще діє замінений токен: ним може скористатися друга вкладка або та сама сторінка,
 * якщо її перезавантажили раніше, ніж надійшла відповідь із новим токеном.
 */
export const REUSE_GRACE_MS = 10 * 1000;

type Tx = Prisma.TransactionClient;

export interface RefreshToken {
  /** Сам токен для cookie; у БД зберігається лише його хеш. */
  token: string;
  expiresAt: Date;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

async function createToken(
  tx: Tx,
  data: { userId: number; familyId: string; expiresAt: Date },
): Promise<RefreshToken> {
  const token = randomBytes(32).toString('base64url');
  await tx.refreshToken.create({ data: { ...data, tokenHash: hashToken(token) } });
  return { token, expiresAt: data.expiresAt };
}

/** Перший токен нового входу. Усі його заміни належать до тієї самої родини. */
export async function startRefreshFamily(tx: Tx, userId: number): Promise<RefreshToken> {
  const now = Date.now();
  await tx.refreshToken.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
  return createToken(tx, {
    userId,
    familyId: randomUUID(),
    expiresAt: new Date(now + REFRESH_TTL_MS),
  });
}

export type Rotation =
  | { status: 'rotated'; userId: number; refresh: RefreshToken }
  | { status: 'invalid' };

/**
 * Замінює токен новим. Кожен токен одноразовий: якщо замінений надіслано ще раз після
 * REUSE_GRACE_MS, його, ймовірно, викрадено, тому завершується весь вхід.
 */
export function rotateRefreshToken(prisma: PrismaClient, token: string): Promise<Rotation> {
  const tokenHash = hashToken(token);
  return prisma.$transaction(async (tx): Promise<Rotation> => {
    const owner = await tx.refreshToken.findUnique({ where: { tokenHash } });
    if (!owner) return { status: 'invalid' };

    // Одночасні оновлення й вихід виконуються по черзі, тому токен перечитуємо після блокування.
    await lockUser(tx, owner.userId);
    const current = await tx.refreshToken.findUnique({ where: { tokenHash } });
    const now = new Date();
    if (!current || current.expiresAt <= now) return { status: 'invalid' };

    const { userId, familyId, expiresAt, usedAt } = current;
    if (usedAt && now.getTime() - usedAt.getTime() > REUSE_GRACE_MS) {
      await tx.refreshToken.deleteMany({ where: { familyId } });
      return { status: 'invalid' };
    }
    // Час першої заміни не змінюємо, інакше повтори подовжували б виняток.
    if (!usedAt) await tx.refreshToken.update({ where: { tokenHash }, data: { usedAt: now } });
    const refresh = await createToken(tx, { userId, familyId, expiresAt });
    return { status: 'rotated', userId, refresh };
  });
}

/** Користувач, чий вхід ще триває. */
export async function findRefreshUserId(
  prisma: PrismaClient,
  token: string,
): Promise<number | null> {
  const current = await prisma.refreshToken.findFirst({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
  });
  return current?.userId ?? null;
}

/** Завершує вхід, до якого належить токен; інші пристрої лишаються в системі. */
export async function revokeRefreshFamily(tx: Tx, token: string): Promise<void> {
  const owner = await tx.refreshToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!owner) return;
  await lockUser(tx, owner.userId);
  await tx.refreshToken.deleteMany({ where: { familyId: owner.familyId } });
}

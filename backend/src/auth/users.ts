import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import type { UserRole } from '../generated/prisma/enums.js';
import { z } from '../validation.js';
import type { GoogleAccount } from './google.js';
import { hashPassword, verifyPassword } from './password.js';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
}

const authUserSelect = { id: true, email: true, role: true } as const;

const MAX_PASSWORD_LENGTH = 128;
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

// strictObject: зайві поля, зокрема role, відхиляються.
export const registerSchema = z.strictObject({
  email,
  password: z.string().min(8).max(MAX_PASSWORD_LENGTH),
});
export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export function findUser(prisma: PrismaClient, id: number): Promise<AuthUser | null> {
  return prisma.user.findUnique({ where: { id }, select: authUserSelect });
}

type Credentials = z.infer<typeof registerSchema>;

/** Блокує користувача до кінця транзакції, щоб його одночасні запити виконувалися по черзі. */
export async function lockUser(tx: Prisma.TransactionClient, userId: number): Promise<void> {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
}

/** Повертає null, якщо email уже зайнято. */
export async function createUser(
  prisma: Prisma.TransactionClient,
  { email, password }: Credentials,
  role: UserRole,
): Promise<AuthUser | null> {
  const passwordHash = await hashPassword(password);
  try {
    return await prisma.user.create({
      data: { email, passwordHash, role },
      select: authUserSelect,
    });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/**
 * Користувача впізнаємо лише за googleId. Якщо email уже має інший акаунт, повертає null:
 * адресу під час реєстрації не підтверджували, тому її міг зайняти хтось інший.
 */
export async function findOrCreateGoogleUser(
  prisma: PrismaClient,
  { id: googleId, email }: GoogleAccount,
): Promise<AuthUser | null> {
  const user = await prisma.user.findUnique({ where: { googleId }, select: authUserSelect });
  if (user) return user;
  try {
    return await prisma.user.create({
      data: { email, googleId, role: 'USER' },
      select: authUserSelect,
    });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

/** false — цей акаунт Google має інший користувач або вже підключено інший Google. */
export async function linkGoogle(
  prisma: PrismaClient,
  userId: number,
  googleId: string,
): Promise<boolean> {
  try {
    const { count } = await prisma.user.updateMany({
      where: { id: userId, OR: [{ googleId: null }, { googleId }] },
      data: { googleId },
    });
    return count === 1;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

let dummyHash: Promise<string> | undefined;

/** Повертає null і для невідомого email, і для хибного пароля, і для акаунта без пароля. */
export async function authenticate(
  prisma: PrismaClient,
  { email, password }: Credentials,
): Promise<AuthUser | null> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.passwordHash) {
    // Однаковий час відповіді не видає, чи зареєстровано email і чи є в акаунта пароль.
    dummyHash ??= hashPassword('dummy-password');
    await verifyPassword(await dummyHash, password);
    return null;
  }
  if (!(await verifyPassword(user.passwordHash, password))) return null;
  return { id: user.id, email: user.email, role: user.role };
}

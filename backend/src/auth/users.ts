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
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Неправильна адреса електронної пошти').max(254));

// strictObject: зайві поля, зокрема role, відхиляються.
export const registerSchema = z.strictObject({
  email,
  password: z.string().min(8).max(MAX_PASSWORD_LENGTH),
});
export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});
/** Повторна автентифікація перед зміною способів входу. */
export const confirmSchema = loginSchema.omit({ email: true });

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
  await lockKeys(prisma, `email:${email}`);
  if (await isEmailTaken(prisma, email)) return null;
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
 * Адреса може бути основною в одному профілі й поштою Google в іншому, а унікальні індекси
 * діють лише в межах стовпця. Тому перевірка й запис тих самих адрес виконуються по черзі.
 */
async function lockKeys(tx: Prisma.TransactionClient, ...keys: string[]): Promise<void> {
  for (const key of keys) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }
}

const lockGoogleAccount = (tx: Prisma.TransactionClient, { id, email }: GoogleAccount) =>
  lockKeys(tx, `google:${id}`, `email:${email}`);

/** Чи використовує адресу інший профіль: як основну або як пошту Google. */
async function isEmailTaken(
  tx: Prisma.TransactionClient,
  email: string,
  ownUserId?: number,
): Promise<boolean> {
  const users = await tx.user.findMany({
    where: { OR: [{ email }, { googleEmail: email }] },
    select: { id: true },
  });
  return users.some(({ id }) => id !== ownUserId);
}

/**
 * Користувача впізнаємо лише за googleId. Без профілю повертає missing або, якщо create, створює
 * його. Зайнятий email профілів не об'єднує: адресу під час реєстрації не підтверджували,
 * тому її міг зайняти хтось інший.
 */
export function resolveGoogleUser(
  prisma: PrismaClient,
  account: GoogleAccount,
  { create }: { create: boolean },
): Promise<AuthUser | 'missing' | 'email-taken'> {
  const { id: googleId, email } = account;
  return prisma.$transaction(async (tx) => {
    await lockGoogleAccount(tx, account);
    const user = await tx.user.findUnique({ where: { googleId }, select: authUserSelect });
    const isTaken = await isEmailTaken(tx, email, user?.id);
    if (user) {
      // Пошту в Google могли змінити; на вхід це не впливає.
      if (!isTaken) await tx.user.updateMany({ where: { googleId }, data: { googleEmail: email } });
      return user;
    }
    if (isTaken) return 'email-taken';
    if (!create) return 'missing';
    return tx.user.create({
      data: { email, googleId, googleEmail: email, role: 'USER' },
      select: authUserSelect,
    });
  });
}

export type LinkResult = 'linked' | 'already-linked' | 'account-taken' | 'link-email-taken';

/** Підключає Google до профілю, не змінюючи основної пошти. */
export function linkGoogle(
  prisma: PrismaClient,
  userId: number,
  account: GoogleAccount,
): Promise<LinkResult> {
  const { id: googleId, email } = account;
  return prisma.$transaction(async (tx) => {
    await lockGoogleAccount(tx, account);
    await lockUser(tx, userId);
    const owner = await tx.user.findUnique({ where: { googleId }, select: { id: true } });
    if (owner && owner.id !== userId) return 'account-taken';
    if (await isEmailTaken(tx, email, userId)) return 'link-email-taken';
    const { count } = await tx.user.updateMany({
      where: { id: userId, OR: [{ googleId: null }, { googleId }] },
      data: { googleId, googleEmail: email },
    });
    return count === 1 ? 'linked' : 'already-linked';
  });
}

/** false — Google є єдиним способом входу, тому його не від'єднано. */
export async function unlinkGoogle(prisma: PrismaClient, userId: number): Promise<boolean> {
  const { count } = await prisma.user.updateMany({
    where: { id: userId, passwordHash: { not: null } },
    data: { googleId: null, googleEmail: null },
  });
  return count === 1;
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

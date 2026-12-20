import { errors, jwtVerify, SignJWT } from 'jose';

export const ACCESS_TTL_MS = 15 * 60 * 1000;

const ALGORITHM = 'HS256';
const ISSUER = 'skill-gap';
const keyOf = (secret: string) => new TextEncoder().encode(secret);

/** Короткоживучий JWT. Містить лише ID: email і роль могли змінитися після видачі. */
export function issueAccessToken(secret: string, userId: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT()
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuer(ISSUER)
    .setSubject(String(userId))
    .setIssuedAt(now)
    .setExpirationTime(now + ACCESS_TTL_MS / 1000)
    .sign(keyOf(secret));
}

/** ID користувача; null — токен підроблено, зіпсовано або прострочено. */
export async function verifyAccessToken(secret: string, token: string): Promise<number | null> {
  try {
    const { payload } = await jwtVerify(token, keyOf(secret), {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      requiredClaims: ['sub', 'exp'],
    });
    const userId = Number(payload.sub);
    return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

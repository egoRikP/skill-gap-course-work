import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { errors, jwtVerify, SignJWT } from 'jose';
import type { AppDeps } from '../app.js';
import { z } from '../validation.js';
import { cookieOptions, readCookie } from './cookie.js';

/** Стільки часу є на сторінку Google. */
const FLOW_TTL_MS = 10 * 60 * 1000;
const COOKIE = { name: 'google_flow', path: '/api/auth/google' };
const ALGORITHM = 'HS256';
/** Інший видавець, ніж в access-токена, тому один не підходить замість іншого. */
const ISSUER = 'skill-gap-google';

const flowSchema = z.object({
  state: z.string(),
  nonce: z.string(),
  verifier: z.string(),
  redirectUri: z.string(),
  /** Сторінка, яку хотів відкрити гість. */
  from: z.string(),
  /** Звідки почато: від цього залежить, що робити з акаунтом Google. */
  intent: z.enum(['login', 'register', 'link']),
  /** Користувач, який підключає Google у профілі; лише для link. */
  linkUserId: z.number().optional(),
});
export type GoogleFlow = z.infer<typeof flowSchema>;

type Deps = Pick<AppDeps, 'jwtSecret' | 'appOrigin'>;

const keyOf = (secret: string) => new TextEncoder().encode(secret);
const random = () => randomBytes(32).toString('base64url');

/** Cookie підписана: інакше в ній можна було б вказати чужий linkUserId. */
export async function startFlow(
  res: Response,
  { jwtSecret, appOrigin }: Deps,
  target: Omit<GoogleFlow, 'state' | 'nonce' | 'verifier'>,
): Promise<GoogleFlow> {
  const flow = { ...target, state: random(), nonce: random(), verifier: random() };
  const token = await new SignJWT(flow)
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuer(ISSUER)
    .setExpirationTime(Math.floor((Date.now() + FLOW_TTL_MS) / 1000))
    .sign(keyOf(jwtSecret));
  res.cookie(COOKIE.name, token, {
    ...cookieOptions(appOrigin),
    path: COOKIE.path,
    maxAge: FLOW_TTL_MS,
  });
  return flow;
}

/** Повертає розпочатий вхід і прибирає cookie, тому state діє один раз. */
export async function finishFlow(
  req: Request,
  res: Response,
  { jwtSecret, appOrigin }: Deps,
): Promise<GoogleFlow | null> {
  res.clearCookie(COOKIE.name, { ...cookieOptions(appOrigin), path: COOKIE.path });
  const token = readCookie(req, COOKIE.name);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, keyOf(jwtSecret), {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      requiredClaims: ['exp'],
    });
    return flowSchema.safeParse(payload).data ?? null;
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

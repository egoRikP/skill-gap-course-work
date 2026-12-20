import type { CookieOptions, Request, Response } from 'express';
import { ACCESS_TTL_MS } from './access-token.js';
import type { RefreshToken } from './refresh-tokens.js';

const ACCESS = { name: 'access_token', path: '/api' };
/** Refresh потрібен лише маршрутам входу, тому з іншими запитами не надсилається. */
const REFRESH = { name: 'refresh_token', path: '/api/auth' };

export function readCookie(req: Request, name: string): string | null {
  const prefix = `${name}=`;
  const pair = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return pair?.slice(prefix.length) || null;
}

export const readAccessToken = (req: Request) => readCookie(req, ACCESS.name);
export const readRefreshToken = (req: Request) => readCookie(req, REFRESH.name);

export function setAuthCookies(
  res: Response,
  { access, refresh }: { access: string; refresh: RefreshToken },
  appOrigin: string,
): void {
  const options = cookieOptions(appOrigin);
  res.cookie(ACCESS.name, access, { ...options, path: ACCESS.path, maxAge: ACCESS_TTL_MS });
  res.cookie(REFRESH.name, refresh.token, {
    ...options,
    path: REFRESH.path,
    expires: refresh.expiresAt,
  });
}

export function clearAuthCookies(res: Response, appOrigin: string): void {
  for (const { name, path } of [ACCESS, REFRESH]) {
    res.clearCookie(name, { ...cookieOptions(appOrigin), path });
  }
}

export function cookieOptions(appOrigin: string): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: appOrigin.startsWith('https:') };
}

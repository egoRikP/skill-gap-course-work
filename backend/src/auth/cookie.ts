import type { CookieOptions, Request, Response } from 'express';
import { SESSION_TTL_MS } from './sessions.js';

const COOKIE_NAME = 'sid';

export function readSessionToken(req: Request): string | null {
  const prefix = `${COOKIE_NAME}=`;
  const pair = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return pair?.slice(prefix.length) || null;
}

export function setSessionCookie(res: Response, token: string, appOrigin: string): void {
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(appOrigin), maxAge: SESSION_TTL_MS });
}

export function clearSessionCookie(res: Response, appOrigin: string): void {
  res.clearCookie(COOKIE_NAME, cookieOptions(appOrigin));
}

function cookieOptions(appOrigin: string): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: appOrigin.startsWith('https:'),
    path: '/',
  };
}

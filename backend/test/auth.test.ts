import express from 'express';
import { SignJWT, UnsecuredJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { requireAdmin } from '../src/auth/middleware.js';
import { ACCESS_TTL_MS, issueAccessToken } from '../src/auth/access-token.js';
import { REFRESH_TTL_MS, REUSE_GRACE_MS } from '../src/auth/refresh-tokens.js';
import { createUser } from '../src/auth/users.js';
import { prisma } from '../src/db.js';
import { handleError } from '../src/http.js';
import { accessCookie, jwtSecret } from './access.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin, jwtSecret });
const credentials = { email: 'user@example.com', password: 'correct horse' };

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE users RESTART IDENTITY CASCADE`;
});

afterAll(() => prisma.$disconnect());

const post = (path: string, body?: object, cookie?: string, target = app) => {
  const req = request(target).post(`/api/auth/${path}`).set('Origin', appOrigin);
  if (cookie) req.set('Cookie', cookie);
  return req.send(body);
};
const me = (cookie?: string) => {
  const req = request(app).get('/api/auth/me');
  return cookie ? req.set('Cookie', cookie) : req;
};
const setCookies = (response: request.Response): string[] => response.get('Set-Cookie') ?? [];
const setCookie = (response: request.Response, name: string): string =>
  setCookies(response).find((cookie) => cookie.startsWith(`${name}=`)) ?? '';
/** Обидві cookie, як їх надіслав би браузер. */
const cookieOf = (response: request.Response): string =>
  setCookies(response)
    .map((cookie) => cookie.split(';')[0]!)
    .join('; ');
const refreshOnly = (cookie: string): string => cookie.split('; ')[1]!;

describe('реєстрація', () => {
  it('створює USER, нормалізує email і виконує вхід', async () => {
    const response = await post('register', { ...credentials, email: '  User@Example.COM ' });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: { id: 1, email: 'user@example.com', role: 'USER', name: null, avatarUrl: null },
    });
    expect((await me(cookieOf(response))).body).toEqual(response.body);
  });

  it('зберігає лише Argon2id-хеш пароля і хеш токена', async () => {
    const cookie = refreshOnly(cookieOf(await post('register', credentials)));
    const token = cookie.replace('refresh_token=', '');
    const user = await prisma.user.findFirstOrThrow({ include: { refreshTokens: true } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(user.refreshTokens).toHaveLength(1);
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(user.refreshTokens[0]?.tokenHash).not.toContain(token);
  });

  it('якщо токен не створено, акаунта теж немає й реєстрацію можна повторити', async () => {
    const failing = prisma.$extends({
      query: {
        refreshToken: {
          create: () => Promise.reject(new Error('Збій створення токена')),
        },
      },
    });
    const broken = createApp({ prisma: failing as unknown as typeof prisma, appOrigin, jwtSecret });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await post('register', credentials, undefined, broken);
    log.mockRestore();
    expect(response.status).toBe(500);
    expect(setCookies(response)).toEqual([]);
    expect(await prisma.user.count()).toBe(0);
    expect((await post('register', credentials)).status).toBe(201);
  });

  it('відхиляє дубль email незалежно від регістру', async () => {
    await post('register', credentials);
    const response = await post('register', { ...credentials, email: 'USER@example.com' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
    expect(await prisma.user.count()).toBe(1);
  });

  it('одночасна реєстрація того самого email створює один запис', async () => {
    const responses = await Promise.all([
      post('register', credentials),
      post('register', credentials),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('не дозволяє призначити собі роль', async () => {
    const response = await post('register', { ...credentials, role: 'ADMIN' });
    expect(response.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });

  it('пояснює помилку пошти українською', async () => {
    const response = await post('register', { ...credentials, email: 'not-an-email' });
    expect(response.body.error.issues[0].message).toBe('Неправильна адреса електронної пошти');
  });

  it.each([
    [{ ...credentials, email: 'not-an-email' }, 'email'],
    [{ ...credentials, password: '1234567' }, 'password'],
    [{ ...credentials, password: 'x'.repeat(129) }, 'password'],
    [{ email: credentials.email }, 'password'],
  ])('відхиляє некоректні дані %#', async (body, path) => {
    const response = await post('register', body);
    expect(response.status).toBe(400);
    expect(response.body.error.issues.map((i: { path: string }) => i.path)).toEqual([path]);
  });
});

describe('вхід', () => {
  beforeEach(() => post('register', credentials));

  it('видає захищені cookie: access на 15 хвилин, refresh на 30 днів', async () => {
    const response = await post('login', credentials);
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(setCookies(response)).toHaveLength(2);
    for (const cookie of setCookies(response)) {
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).not.toContain('Secure');
    }
    const access = setCookie(response, 'access_token');
    expect(access).toContain('Path=/api;');
    expect(access).toContain(`Max-Age=${ACCESS_TTL_MS / 1000}`);
    // Refresh надсилається лише маршрутам входу.
    const refresh = setCookie(response, 'refresh_token');
    expect(refresh).toContain('Path=/api/auth;');
    const expires = Date.parse(/Expires=([^;]+)/.exec(refresh)![1]!);
    expect(Math.abs(expires - Date.now() - REFRESH_TTL_MS)).toBeLessThan(60_000);
    // Самих токенів у відповіді немає: скрипти сторінки їх не бачать.
    expect(Object.keys(response.body)).toEqual(['user']);
  });

  it('для https-адреси додає Secure', async () => {
    const httpsOrigin = 'https://example.com';
    const response = await request(createApp({ prisma, appOrigin: httpsOrigin, jwtSecret }))
      .post('/api/auth/login')
      .set('Origin', httpsOrigin)
      .send(credentials);
    expect(setCookies(response).map((cookie) => cookie.includes('Secure'))).toEqual([true, true]);
  });

  it('однаково відповідає на невідомий email і хибний пароль', async () => {
    const wrongPassword = await post('login', { ...credentials, password: 'wrong password' });
    const unknownEmail = await post('login', { ...credentials, email: 'other@example.com' });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(setCookies(wrongPassword)).toEqual([]);
  });

  it.each([
    { trustProxy: 1, status: 401, name: 'за проксі рахує спроби кожного клієнта окремо' },
    { trustProxy: 0, status: 429, name: 'без проксі не вірить X-Forwarded-For' },
  ])('$name', async ({ trustProxy, status }) => {
    const target = request(createApp({ prisma, appOrigin, jwtSecret, trustProxy }));
    const login = (ip: string) =>
      target
        .post('/api/auth/login')
        .set('Origin', appOrigin)
        .set('X-Forwarded-For', ip)
        .send({ ...credentials, password: 'wrong password' });
    for (let i = 0; i < 10; i++) await login('203.0.113.1');
    expect((await login('203.0.113.1')).status).toBe(429);
    expect((await login('203.0.113.2')).status).toBe(status);
  });

  it('після десяти невдалих спроб відхиляє навіть правильний пароль', async () => {
    const limited = request(createApp({ prisma, appOrigin, jwtSecret }));
    const login = (password: string) =>
      limited
        .post('/api/auth/login')
        .set('Origin', appOrigin)
        .send({ ...credentials, password });
    for (let i = 0; i < 10; i++) expect((await login('wrong password')).status).toBe(401);
    const blocked = await login(credentials.password);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('повторний вхід відкликає попередній вхід цього браузера', async () => {
    const first = cookieOf(await post('login', credentials));
    const second = cookieOf(await post('login', credentials, first));
    expect(second).not.toBe(first);
    expect((await post('refresh', undefined, first)).status).toBe(401);
    expect((await post('refresh', undefined, second)).status).toBe(204);
  });
});

describe('access-токен', () => {
  const token = (changes: { key?: string; issuer?: string; exp?: number; sub?: string } = {}) =>
    new SignJWT()
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(changes.issuer ?? 'skill-gap')
      .setSubject(changes.sub ?? '1')
      .setExpirationTime(Math.floor(Date.now() / 1000) + (changes.exp ?? 60))
      .sign(new TextEncoder().encode(changes.key ?? jwtSecret));
  const withToken = async (value: string | Promise<string>) =>
    (await me(`access_token=${await value}`)).status;

  beforeEach(() => post('register', credentials));

  it('пропускає чинний токен і відхиляє гостя, підробку та прострочений', async () => {
    expect(await withToken(token())).toBe(200);
    expect((await me()).status).toBe(401);
    expect(await withToken('forged')).toBe(401);
    expect(await withToken(token({ key: 'x'.repeat(32) }))).toBe(401);
    expect(await withToken(token({ issuer: 'other' }))).toBe(401);
    expect(await withToken(token({ sub: 'admin' }))).toBe(401);
    expect(await withToken(token({ exp: -1 }))).toBe(401);
    // Токен без підпису (alg: none).
    const unsigned = new UnsecuredJWT().setIssuer('skill-gap').setSubject('1');
    expect(await withToken(unsigned.setExpirationTime('1h').encode())).toBe(401);
  });

  it('містить лише ID і строки, без email та ролі', async () => {
    const [, payload] = (await issueAccessToken(jwtSecret, 1)).split('.');
    const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString());
    expect(Object.keys(claims).sort()).toEqual(['exp', 'iat', 'iss', 'sub']);
    expect(claims.exp - claims.iat).toBe(15 * 60);
  });

  it('токен видаленого користувача не діє', async () => {
    const cookie = await accessCookie(1);
    await prisma.user.deleteMany();
    expect((await me(cookie)).status).toBe(401);
  });

  it('refresh-токен не підходить замість access', async () => {
    const refresh = refreshOnly(cookieOf(await post('login', credentials)));
    expect((await me(refresh)).status).toBe(401);
  });
});

describe('оновлення входу', () => {
  const refresh = (cookie?: string) => post('refresh', undefined, cookie);
  let cookie: string;
  beforeEach(async () => {
    cookie = cookieOf(await post('register', credentials));
  });
  /** Ніби токен замінили давніше, ніж діє виняток для одночасних запитів. */
  const ageUsedTokens = () =>
    prisma.refreshToken.updateMany({
      where: { usedAt: { not: null } },
      data: { usedAt: new Date(Date.now() - REUSE_GRACE_MS - 1000) },
    });

  it('без access-токена видає нову пару, а строк входу не подовжує', async () => {
    const { expiresAt } = await prisma.refreshToken.findFirstOrThrow();
    const response = await refresh(refreshOnly(cookie));
    expect(response.status).toBe(204);
    const next = cookieOf(response);
    expect(refreshOnly(next)).not.toBe(refreshOnly(cookie));
    expect((await me(next)).status).toBe(200);

    const tokens = await prisma.refreshToken.findMany();
    expect(tokens).toHaveLength(2);
    expect(new Set(tokens.map(({ familyId }) => familyId)).size).toBe(1);
    for (const token of tokens) expect(token.expiresAt).toEqual(expiresAt);
    expect((await refresh(next)).status).toBe(204);
  });

  it('повторне використання заміненого токена завершує весь цей вхід, але не інші', async () => {
    const other = cookieOf(await post('login', credentials));
    const next = cookieOf(await refresh(cookie));
    await ageUsedTokens();

    const stolen = await refresh(cookie);
    expect(stolen.status).toBe(401);
    expect(setCookies(stolen).every((value) => value.includes('Expires=Thu, 01 Jan 1970'))).toBe(
      true,
    );
    expect((await refresh(next)).status).toBe(401);
    expect((await refresh(other)).status).toBe(204);
  });

  it('одночасні запити отримують чинні токени того самого входу', async () => {
    const responses = await Promise.all([refresh(cookie), refresh(cookie), refresh(cookie)]);
    expect(responses.map(({ status }) => status)).toEqual([204, 204, 204]);
    for (const response of responses) {
      expect((await refresh(cookieOf(response))).status).toBe(204);
    }
    const families = await prisma.refreshToken.groupBy({ by: ['familyId'] });
    expect(families).toHaveLength(1);
  });

  it('загублену відповідь можна повторити, але виняток повтори не подовжують', async () => {
    await refresh(cookie);
    const used = await prisma.refreshToken.findFirstOrThrow({ where: { usedAt: { not: null } } });
    const retried = await refresh(cookie);
    expect(retried.status).toBe(204);
    expect((await me(cookieOf(retried))).status).toBe(200);
    const same = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: used.tokenHash } });
    expect(same.usedAt).toEqual(used.usedAt);
  });

  it('вихід відкликає вхід, навіть якщо збігся з оновленням', async () => {
    const other = cookieOf(await post('login', credentials));
    const [refreshed, logout] = await Promise.all([
      refresh(cookie),
      post('logout', undefined, cookie),
    ]);
    expect(logout.status).toBe(204);
    expect(setCookies(logout)).toHaveLength(2);
    if (refreshed.status === 204) expect((await refresh(cookieOf(refreshed))).status).toBe(401);
    expect((await refresh(cookie)).status).toBe(401);
    expect((await refresh(other)).status).toBe(204);
    expect((await post('logout')).status).toBe(204);
  });

  it('гість, невідомий і прострочений токени отримують 401', async () => {
    expect((await refresh()).status).toBe(401);
    expect((await refresh('refresh_token=forged')).status).toBe(401);
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await refresh(cookie)).status).toBe(401);

    // Прострочені токени видаляються під час наступного входу.
    await post('login', credentials);
    expect(await prisma.refreshToken.count()).toBe(1);
  });

  it('приймає запит лише зі сторінок застосунку', async () => {
    const response = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(response.status).toBe(403);
    expect((await refresh(cookie)).status).toBe(204);
  });
});

describe('requireAdmin', () => {
  const adminApp = express();
  adminApp.get('/admin', requireAdmin({ prisma, jwtSecret }), (_req, res) => {
    res.json({ ok: true });
  });
  adminApp.use(handleError);
  const getAdmin = (cookie = '') => request(adminApp).get('/admin').set('Cookie', cookie);

  it('пропускає лише ADMIN', async () => {
    const admin = { ...credentials, email: 'admin@example.com' };
    await createUser(prisma, admin, 'ADMIN');

    expect((await getAdmin()).status).toBe(401);
    expect((await getAdmin(cookieOf(await post('register', credentials)))).status).toBe(403);
    expect((await getAdmin(cookieOf(await post('login', admin)))).status).toBe(200);
  });

  it('одразу враховує зміну ролі', async () => {
    const cookie = cookieOf(await post('register', credentials));
    await prisma.user.updateMany({ data: { role: 'ADMIN' } });
    expect((await getAdmin(cookie)).status).toBe(200);
  });
});

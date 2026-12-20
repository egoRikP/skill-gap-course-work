import express from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { requireAdmin } from '../src/auth/middleware.js';
import { SESSION_TTL_MS } from '../src/auth/sessions.js';
import { createUser } from '../src/auth/users.js';
import { prisma } from '../src/db.js';
import { handleError } from '../src/http.js';

const appOrigin = 'http://localhost:5173';
const app = createApp({ prisma, appOrigin });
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
const setCookie = (response: request.Response): string => response.get('Set-Cookie')?.[0] ?? '';
const cookieOf = (response: request.Response): string => setCookie(response).split(';')[0]!;

describe('реєстрація', () => {
  it('створює USER, нормалізує email і виконує вхід', async () => {
    const response = await post('register', { ...credentials, email: '  User@Example.COM ' });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ user: { id: 1, email: 'user@example.com', role: 'USER' } });
    expect((await me(cookieOf(response))).body).toEqual(response.body);
  });

  it('зберігає лише Argon2id-хеш пароля і хеш токена', async () => {
    const token = cookieOf(await post('register', credentials)).replace('sid=', '');
    const user = await prisma.user.findFirstOrThrow({ include: { sessions: true } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(user.sessions).toHaveLength(1);
    expect(user.sessions[0]?.tokenHash).not.toContain(token);
  });

  it('якщо сесію не створено, акаунта теж немає й реєстрацію можна повторити', async () => {
    const failing = prisma.$extends({
      query: {
        session: {
          create: () => Promise.reject(new Error('Збій створення сесії')),
        },
      },
    });
    const broken = createApp({ prisma: failing as unknown as typeof prisma, appOrigin });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await post('register', credentials, undefined, broken);
    log.mockRestore();
    expect(response.status).toBe(500);
    expect(setCookie(response)).toBe('');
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

  it('видає захищену cookie на 7 днів', async () => {
    const response = await post('login', credentials);
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const cookie = setCookie(response);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain(`Max-Age=${SESSION_TTL_MS / 1000}`);
    expect(cookie).not.toContain('Secure');
  });

  it('для https-адреси додає Secure', async () => {
    const httpsOrigin = 'https://example.com';
    const response = await request(createApp({ prisma, appOrigin: httpsOrigin }))
      .post('/api/auth/login')
      .set('Origin', httpsOrigin)
      .send(credentials);
    expect(setCookie(response)).toContain('Secure');
  });

  it('однаково відповідає на невідомий email і хибний пароль', async () => {
    const wrongPassword = await post('login', { ...credentials, password: 'wrong password' });
    const unknownEmail = await post('login', { ...credentials, email: 'other@example.com' });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(setCookie(wrongPassword)).toBe('');
  });

  it('після десяти невдалих спроб відхиляє навіть правильний пароль', async () => {
    const limited = request(createApp({ prisma, appOrigin }));
    const login = (password: string) =>
      limited.post('/api/auth/login').set('Origin', appOrigin).send({ ...credentials, password });
    for (let i = 0; i < 10; i++) expect((await login('wrong password')).status).toBe(401);
    const blocked = await login(credentials.password);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('повторний вхід змінює токен і завершує попередню сесію браузера', async () => {
    const first = cookieOf(await post('login', credentials));
    const second = cookieOf(await post('login', credentials, first));
    expect(second).not.toBe(first);
    expect((await me(first)).status).toBe(401);
    expect((await me(second)).status).toBe(200);
  });
});

describe('сесія', () => {
  it('гість і підроблений токен отримують 401', async () => {
    expect((await me()).status).toBe(401);
    expect((await me('sid=forged')).status).toBe(401);
  });

  it('вихід завершує лише поточну сесію', async () => {
    const first = cookieOf(await post('register', credentials));
    const second = cookieOf(await post('login', credentials));

    const response = await post('logout', undefined, first);
    expect(response.status).toBe(204);
    expect(setCookie(response)).toContain('Expires=Thu, 01 Jan 1970');
    expect((await me(first)).status).toBe(401);
    expect((await me(second)).status).toBe(200);
    expect((await post('logout')).status).toBe(204);
  });

  it('прострочена сесія не діє і видаляється під час наступного входу', async () => {
    const cookie = cookieOf(await post('register', credentials));
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await me(cookie)).status).toBe(401);

    await post('login', credentials);
    expect(await prisma.session.count()).toBe(1);
  });
});

describe('requireAdmin', () => {
  const adminApp = express();
  adminApp.get('/admin', requireAdmin(prisma), (_req, res) => {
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

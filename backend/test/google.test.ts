import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth/users.js';
import { prisma } from '../src/db.js';
import { accessCookie, jwtSecret } from './access.js';
import { startFakeGoogle, type FakeAccount } from './fake-google.js';

const appOrigin = 'http://localhost:5173';
const credentials = { email: 'user@example.com', password: 'correct horse' };
const ACCOUNT: FakeAccount = { sub: 'google-1', email: 'User@Example.com' };

let google: Awaited<ReturnType<typeof startFakeGoogle>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  google = await startFakeGoogle();
  app = createApp({ prisma, appOrigin, jwtSecret, google: google.config });
});
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE users RESTART IDENTITY CASCADE`;
});
afterAll(async () => {
  await google.close();
  await prisma.$disconnect();
});

/** Окремий браузер, що зберігає й видаляє cookie. */
function browser() {
  const jar = new Map<string, string>();
  return async (method: 'get' | 'post', path: string, body?: object) => {
    const cookies = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
    const call = request(app)[method](`/api/auth/${path}`).set('Origin', appOrigin);
    const response = await call.set('Cookie', cookies).send(body);
    for (const cookie of response.get('Set-Cookie') ?? []) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (value) jar.set(name!, value);
      else jar.delete(name!);
    }
    return response;
  };
}
type Browser = ReturnType<typeof browser>;

const start = async (user: Browser, path = 'login', body?: object) => {
  const response = await user('post', `google/${path}`, body);
  expect(response.status).toBe(200);
  return response.body.url as string;
};
const signIn = async (user: Browser, account = ACCOUNT, body?: object) =>
  user('get', `google/callback${google.approve(await start(user, 'login', body), account)}`);
const link = async (user: Browser, account = ACCOUNT) =>
  user('get', `google/callback${google.approve(await start(user, 'link'), account)}`);

describe('вхід через Google', () => {
  it('створює USER, а далі впізнає його за ідентифікатором, а не за email', async () => {
    const user = browser();
    const first = await signIn(user, ACCOUNT, { from: '/goal/roadmap?a=1#b' });
    expect(first.status).toBe(303);
    expect(first.get('Location')).toBe('/goal/roadmap?a=1#b');
    const expected = { user: { id: 1, email: 'user@example.com', role: 'USER' } };
    expect((await user('get', 'me')).body).toEqual(expected);
    expect((await user('post', 'refresh')).status).toBe(204);

    const renamed = browser();
    const second = await signIn(renamed, { ...ACCOUNT, email: 'new@example.com' });
    expect(second.get('Location')).toBe('/goal');
    expect((await renamed('get', 'me')).body).toEqual(expected);
    expect(await prisma.user.count()).toBe(1);
  });

  it('надсилає на Google одноразові state, nonce і PKCE без секрету', async () => {
    const [first, second] = [await start(browser()), await start(browser())];
    const params = new URL(first).searchParams;
    expect(Object.fromEntries(params)).toMatchObject({
      client_id: google.config.clientId,
      redirect_uri: `${appOrigin}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email',
      code_challenge_method: 'S256',
    });
    for (const name of ['state', 'nonce', 'code_challenge']) {
      expect(params.get(name)!.length).toBeGreaterThanOrEqual(43);
      expect(new URL(second).searchParams.get(name)).not.toBe(params.get(name));
    }
    expect(first).not.toContain(google.config.clientSecret);
  });

  it('не об’єднує акаунти з однаковим email', async () => {
    await createUser(prisma, credentials, 'ADMIN');
    const user = browser();
    expect((await signIn(user)).get('Location')).toBe('/login?google=email-taken');
    expect((await user('get', 'me')).status).toBe(401);
    expect((await prisma.user.findFirstOrThrow()).googleId).toBeNull();
  });

  it('акаунт без пароля не приймає жодного пароля', async () => {
    await signIn(browser());
    const response = await browser()('post', 'login', credentials);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it.each<[string, Partial<FakeAccount>]>([
    ['чужий підпис', { foreignKey: true }],
    ['прострочений токен', { expired: true }],
    ['інший отримувач', { claims: { aud: 'other-client' } }],
    ['інший видавець', { claims: { iss: 'https://evil.example' } }],
    ['інший nonce', { claims: { nonce: 'other' } }],
    ['непідтверджений email', { claims: { email_verified: false } }],
  ])('відхиляє: %s', async (_name, changes) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = browser();
    const response = await signIn(user, { ...ACCOUNT, ...changes });
    expect(response.get('Location')).toBe('/login?google=failed');
    expect((await user('get', 'me')).status).toBe(401);
    expect(await prisma.user.count()).toBe(0);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it('відхиляє чужий, підмінений і повторний callback', async () => {
    const failed = '/login?google=failed';
    const user = browser();
    const query = google.approve(await start(user), ACCOUNT);
    // Посилання з кодом зловмисника відкрито в іншому браузері.
    expect((await browser()('get', `google/callback${query}`)).get('Location')).toBe(failed);
    expect((await user('get', 'google/callback?code=x&state=other')).get('Location')).toBe(failed);
    // Перша ж відповідь, навіть невдала, завершує розпочатий вхід.
    expect((await user('get', `google/callback${query}`)).get('Location')).toBe(failed);
    expect(await prisma.user.count()).toBe(0);
  });

  it('відмову на сторінці Google відрізняє від помилки', async () => {
    const user = browser();
    const state = new URL(await start(user)).searchParams.get('state');
    const response = await user('get', `google/callback?error=access_denied&state=${state}`);
    expect(response.get('Location')).toBe('/login?google=cancelled');
  });

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'goal'])(
    'не повертає на іншу адресу: %s',
    async (from) => {
      expect((await browser()('post', 'google/login', { from })).status).toBe(400);
    },
  );
});

describe('підключення Google у профілі', () => {
  async function registered(email = credentials.email) {
    const user = browser();
    expect((await user('post', 'register', { ...credentials, email })).status).toBe(201);
    return user;
  }

  it('підключає до поточного акаунта, після чого працюють обидва входи', async () => {
    const user = await registered();
    const status = () => user('get', 'google/link').then(({ body }) => body);
    expect(await status()).toEqual({ available: true, linked: false });
    expect((await link(user)).get('Location')).toBe('/profile?google=linked');
    expect(await status()).toEqual({ available: true, linked: true });

    const other = browser();
    await signIn(other);
    expect((await other('get', 'me')).body.user.id).toBe(1);
    expect((await browser()('post', 'login', credentials)).status).toBe(200);
  });

  it('не підключає зайнятий акаунт Google і не замінює вже підключений', async () => {
    await link(await registered());
    const second = await registered('second@example.com');
    expect((await link(second)).get('Location')).toBe('/profile?google=account-taken');
    await link(second, { sub: 'google-2', email: 'second@example.com' });
    const replaced = await link(second, { sub: 'google-3', email: 'third@example.com' });
    expect(replaced.get('Location')).toBe('/profile?google=account-taken');
    const users = await prisma.user.findMany({ orderBy: { id: 'asc' } });
    expect(users.map(({ googleId }) => googleId)).toEqual(['google-1', 'google-2']);
  });

  it('не підключає, якщо користувач тим часом вийшов або змінив акаунт', async () => {
    await registered('second@example.com');
    for (const change of ['logout', 'login']) {
      const user = await registered(`${change}@example.com`);
      const query = google.approve(await start(user, 'link'), ACCOUNT);
      await user('post', change, { ...credentials, email: 'second@example.com' });
      const response = await user('get', `google/callback${query}`);
      expect(response.get('Location')).toBe('/profile?google=failed');
    }
    expect(await prisma.user.count({ where: { googleId: { not: null } } })).toBe(0);
  });

  it('потребує входу та запиту зі сторінки застосунку', async () => {
    expect((await browser()('post', 'google/link')).status).toBe(401);
    const foreign = request(app)
      .post('/api/auth/google/link')
      .set('Origin', 'https://evil.example');
    expect((await foreign).status).toBe(403);
  });
});

it('без ключів Google повідомляє, що вхід недоступний, а решта працює', async () => {
  const plain = createApp({ prisma, appOrigin, jwtSecret });
  await createUser(prisma, credentials, 'USER');
  const cookie = await accessCookie(1);
  expect((await request(plain).get('/api/auth/google')).body).toEqual({ available: false });
  const status = await request(plain).get('/api/auth/google/link').set('Cookie', cookie);
  expect(status.body).toEqual({ available: false, linked: false });
  const post = (path: string) => request(plain).post(`/api/auth/${path}`).set('Origin', appOrigin);
  expect((await post('google/login')).body.error.code).toBe('GOOGLE_UNAVAILABLE');
  expect((await post('login').send(credentials)).status).toBe(200);
});

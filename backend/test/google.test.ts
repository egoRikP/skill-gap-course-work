import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { SIGNUP_TTL_MS } from '../src/auth/google-signup.js';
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
const through =
  (path: string) =>
  async (user: Browser, account = ACCOUNT, body?: object) =>
    user('get', `google/callback${google.approve(await start(user, path, body), account)}`);
const signIn = through('login');
const signUp = through('register');
const password = { password: credentials.password };
const link = (user: Browser, account = ACCOUNT) => through('link')(user, account, password);
const linkStatus = (user: Browser) => user('get', 'google/link').then(({ body }) => body);

async function registered(email = credentials.email) {
  const user = browser();
  expect((await user('post', 'register', { ...credentials, email })).status).toBe(201);
  return user;
}

describe('вхід через Google', () => {
  it('реєструє USER, а далі впізнає його за ідентифікатором, а не за email', async () => {
    const user = browser();
    const first = await signUp(user, ACCOUNT, { from: '/goal/roadmap?a=1#b' });
    expect(first.status).toBe(303);
    expect(first.get('Location')).toBe('/goal/roadmap?a=1#b');
    const expected = {
      user: { id: 1, email: 'user@example.com', role: 'USER', name: null, avatarUrl: null },
    };
    expect((await user('get', 'me')).body).toEqual(expected);
    expect((await user('post', 'refresh')).status).toBe(204);

    const renamed = browser();
    const second = await signIn(renamed, { ...ACCOUNT, email: 'new@example.com' });
    expect(second.get('Location')).toBe('/goal');
    expect((await renamed('get', 'me')).body).toEqual(expected);
    expect((await linkStatus(renamed)).email).toBe('new@example.com');
    expect(await prisma.user.count()).toBe(1);
  });

  it('реєстрація з уже підключеним Google виконує вхід', async () => {
    await link(await registered(), { ...ACCOUNT, email: 'google@example.com' });
    const user = browser();
    expect((await signUp(user)).get('Location')).toBe('/goal');
    expect((await user('get', 'me')).body.user).toMatchObject({ id: 1, email: credentials.email });
    expect(await prisma.user.count()).toBe(1);
  });

  it('одночасна реєстрація створює один профіль', async () => {
    const users = [browser(), browser(), browser()];
    const responses = await Promise.all(users.map((user) => signUp(user)));
    expect(responses.map((response) => response.get('Location'))).toEqual(Array(3).fill('/goal'));
    expect(await prisma.user.count()).toBe(1);
  });

  it('надсилає на Google одноразові state, nonce і PKCE без секрету', async () => {
    const [first, second] = [await start(browser()), await start(browser())];
    const params = new URL(first).searchParams;
    expect(Object.fromEntries(params)).toMatchObject({
      client_id: google.config.clientId,
      redirect_uri: `${appOrigin}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      code_challenge_method: 'S256',
    });
    for (const name of ['state', 'nonce', 'code_challenge']) {
      expect(params.get(name)!.length).toBeGreaterThanOrEqual(43);
      expect(new URL(second).searchParams.get(name)).not.toBe(params.get(name));
    }
    expect(first).not.toContain(google.config.clientSecret);
  });

  it.each([signIn, signUp])('не об’єднує акаунти з однаковим email', async (enter) => {
    await createUser(prisma, credentials, 'ADMIN');
    const user = browser();
    expect((await enter(user)).get('Location')).toBe('/login?google=email-taken');
    expect((await user('get', 'me')).status).toBe(401);
    expect((await prisma.user.findFirstOrThrow()).googleId).toBeNull();
  });

  it('акаунт без пароля не приймає жодного пароля', async () => {
    await signUp(browser());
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
    const response = await signUp(user, { ...ACCOUNT, ...changes });
    expect(response.get('Location')).toBe('/register?google=failed');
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

describe('підтвердження створення акаунта', () => {
  const pending = (user: Browser) => user('get', 'google/signup').then(({ body }) => body.signup);
  const confirm = (user: Browser) => user('post', 'google/signup');

  it('вхід без профілю створює його лише після згоди', async () => {
    const user = browser();
    const response = await signIn(user, ACCOUNT, { from: '/goal/roadmap' });
    expect(response.get('Location')).toBe('/login?google=confirm');
    expect(await pending(user)).toEqual({ email: 'user@example.com', from: '/goal/roadmap' });
    expect((await user('get', 'me')).status).toBe(401);
    expect(await prisma.user.count()).toBe(0);

    const confirmed = await confirm(user);
    expect(confirmed.status).toBe(201);
    expect(confirmed.body).toEqual({ from: '/goal/roadmap' });
    expect((await user('get', 'me')).body.user).toMatchObject({
      id: 1,
      email: 'user@example.com',
      role: 'USER',
    });
  });

  it('підтвердження одноразове навіть зі збереженою cookie', async () => {
    const user = browser();
    const cookies = (await signIn(user)).get('Set-Cookie')!;
    const cookie = cookies.find((item) => item.startsWith('google_signup='))!;
    expect(cookie).toContain('HttpOnly');
    const replay = () =>
      request(app)
        .post('/api/auth/google/signup')
        .set('Origin', appOrigin)
        .set('Cookie', cookie.split(';')[0]!);
    const statuses = (await Promise.all([replay(), replay()])).map(({ status }) => status);
    expect(statuses.sort()).toEqual([201, 410]);
    expect((await replay()).body.error.code).toBe('SIGNUP_EXPIRED');
    expect(await prisma.user.count()).toBe(1);
  });

  it('скасування й вибір іншого акаунта відкидають попередній', async () => {
    const user = browser();
    await signIn(user);
    expect((await user('post', 'google/signup/cancel')).status).toBe(204);
    expect(await pending(user)).toBeNull();
    expect((await confirm(user)).status).toBe(410);

    await signIn(user);
    const url = await start(user);
    expect(new URL(url).searchParams.get('prompt')).toBe('select_account');
    expect((await confirm(user)).status).toBe(410);
    await user(
      'get',
      `google/callback${google.approve(url, { sub: 'google-2', email: 'other@example.com' })}`,
    );
    expect((await pending(user)).email).toBe('other@example.com');
    expect(await prisma.user.count()).toBe(0);
  });

  it('не діє без cookie, з чужого сайту та після завершення строку', async () => {
    expect((await confirm(browser())).status).toBe(410);
    const foreign = request(app).post('/api/auth/google/signup').set('Origin', 'https://evil.example');
    expect((await foreign).status).toBe(403);

    const user = browser();
    await signIn(user);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + SIGNUP_TTL_MS);
    try {
      expect(await pending(user)).toBeNull();
      expect((await confirm(user)).status).toBe(410);
    } finally {
      clock.mockRestore();
    }
  });

  it('повідомляє, якщо пошту тим часом зайняли', async () => {
    const user = browser();
    await signIn(user);
    await registered();
    const response = await confirm(user);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
    expect(await prisma.user.count()).toBe(1);
  });
});

describe('підключення Google у профілі', () => {
  it('підключає до поточного акаунта, після чого працюють обидва входи', async () => {
    const user = await registered();
    const state = { available: true, hasPassword: true };
    expect(await linkStatus(user)).toEqual({ ...state, linked: false, email: null });
    const account = { ...ACCOUNT, email: 'google@example.com' };
    expect((await link(user, account)).get('Location')).toBe('/profile?google=linked');
    expect(await linkStatus(user)).toEqual({ ...state, linked: true, email: account.email });
    expect((await user('get', 'me')).body.user.email).toBe(credentials.email);
    expect(await prisma.user.count()).toBe(1);

    const other = browser();
    await signIn(other, account);
    expect((await other('get', 'me')).body.user.id).toBe(1);
    expect((await browser()('post', 'login', credentials)).status).toBe(200);
  });

  it('не підключає зайнятий акаунт Google і не замінює вже підключений', async () => {
    await link(await registered());
    const second = await registered('second@example.com');
    // Email у Google змінено, тому зайнятість визначає саме sub.
    const renamed = { ...ACCOUNT, email: 'renamed@example.com' };
    expect((await link(second, renamed)).get('Location')).toBe('/profile?google=account-taken');

    await link(second, { sub: 'google-2', email: 'second@example.com' });
    const again = await second('post', 'google/link', password);
    expect(again.body.error.code).toBe('GOOGLE_ALREADY_LINKED');
    const users = await prisma.user.findMany({ orderBy: { id: 'asc' } });
    expect(users.map(({ googleId }) => googleId)).toEqual(['google-1', 'google-2']);
  });

  it('не замінює Google, підключений в іншій вкладці', async () => {
    const user = await registered();
    const query = google.approve(await start(user, 'link', password), ACCOUNT);
    await prisma.user.update({ where: { id: 1 }, data: { googleId: 'google-2' } });
    const response = await user('get', `google/callback${query}`);
    expect(response.get('Location')).toBe('/profile?google=already-linked');
    expect((await prisma.user.findFirstOrThrow()).googleId).toBe('google-2');
  });

  it('одна адреса не належить двом профілям', async () => {
    const user = await registered();
    await registered('second@example.com');
    const taken = await link(user, { ...ACCOUNT, email: 'second@example.com' });
    expect(taken.get('Location')).toBe('/profile?google=link-email-taken');

    await link(user, { ...ACCOUNT, email: 'google@example.com' });
    const byPassword = await browser()('post', 'register', {
      ...credentials,
      email: 'google@example.com',
    });
    expect(byPassword.body.error.code).toBe('EMAIL_TAKEN');
    const byGoogle = await signUp(browser(), { sub: 'google-2', email: 'google@example.com' });
    expect(byGoogle.get('Location')).toBe('/login?google=email-taken');
    expect(await prisma.user.count()).toBe(2);
  });

  it('одночасна реєстрація тієї самої адреси паролем і через Google дає один профіль', async () => {
    await Promise.all([signUp(browser()), browser()('post', 'register', credentials)]);
    expect(await prisma.user.count()).toBe(1);
  });

  it('зайнята нова пошта Google не заважає входу', async () => {
    const user = await registered();
    await link(user, { ...ACCOUNT, email: 'google@example.com' });
    await registered('second@example.com');
    const response = await signIn(user, { ...ACCOUNT, email: 'second@example.com' });
    expect(response.get('Location')).toBe('/goal');
    expect((await linkStatus(user)).email).toBe('google@example.com');
  });

  it('підключення й від’єднання потребують правильного пароля', async () => {
    // Окрема адреса: лічильник спроб не обнуляється між тестами.
    const user = await registered('limited@example.com');
    for (const path of ['google/link', 'google/unlink']) {
      expect((await user('post', path)).status).toBe(400);
      const wrong = await user('post', path, { password: 'wrong' });
      expect(wrong.status).toBe(403);
      expect(wrong.body.error.code).toBe('INVALID_PASSWORD');
    }
    // Обмеження спроб спільне з входом.
    for (let i = 0; i < 8; i++) await user('post', 'google/unlink', { password: 'wrong' });
    expect((await user('post', 'google/link', password)).status).toBe(429);
  });

  it('від’єднує Google, зберігаючи профіль і вхід за паролем', async () => {
    const user = await registered();
    await link(user);
    expect((await user('post', 'google/unlink', password)).status).toBe(204);
    expect(await linkStatus(user)).toMatchObject({ linked: false, email: null });
    expect((await user('get', 'me')).body.user.id).toBe(1);
    expect((await browser()('post', 'login', credentials)).body.user.id).toBe(1);
    // Google тепер вільний, але пошта профілю — ні.
    expect((await signIn(browser())).get('Location')).toBe('/login?google=email-taken');
  });

  it('не від’єднує єдиний спосіб входу', async () => {
    const user = browser();
    await signUp(user);
    expect(await linkStatus(user)).toMatchObject({ linked: true, hasPassword: false });
    const response = await user('post', 'google/unlink', password);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('LAST_LOGIN_METHOD');
    expect((await prisma.user.findFirstOrThrow()).googleId).toBe('google-1');
  });

  it('не підключає, якщо користувач тим часом вийшов або змінив акаунт', async () => {
    await registered('second@example.com');
    for (const change of ['logout', 'login']) {
      const user = await registered(`${change}@example.com`);
      const query = google.approve(await start(user, 'link', password), ACCOUNT);
      await user('post', change, { ...credentials, email: 'second@example.com' });
      const response = await user('get', `google/callback${query}`);
      expect(response.get('Location')).toBe('/profile?google=failed');
    }
    expect(await prisma.user.count({ where: { googleId: { not: null } } })).toBe(0);
  });

  it('потребує входу та запиту зі сторінки застосунку', async () => {
    expect((await browser()('post', 'google/link')).status).toBe(401);
    expect((await browser()('post', 'google/unlink')).status).toBe(401);
    const foreign = request(app)
      .post('/api/auth/google/link')
      .set('Origin', 'https://evil.example');
    expect((await foreign).status).toBe(403);
  });
});

describe('ім’я та фото Google', () => {
  const PHOTO = 'https://lh3.googleusercontent.com/a/photo';
  const withProfile = (claims: object) => ({ ...ACCOUNT, claims: { ...claims } });
  const FULL = withProfile({ name: ' Ігор Палига ', picture: PHOTO });
  const shown = async (user: Browser) => {
    const { name, avatarUrl } = (await user('get', 'me')).body.user;
    return { name, avatarUrl };
  };

  it.each<[string, (user: Browser) => Promise<unknown>]>([
    ['реєстрація', (user) => signUp(user, FULL)],
    [
      'підтвердження після входу',
      async (user) => {
        await signIn(user, FULL);
        await user('post', 'google/signup');
      },
    ],
  ])('зберігає їх: %s', async (_name, enter) => {
    const user = browser();
    await enter(user);
    expect(await shown(user)).toEqual({ name: 'Ігор Палига', avatarUrl: PHOTO });
  });

  it('вхід доповнює порожнє й оновлює фото, але не змінює наявного імені', async () => {
    const user = browser();
    await signUp(user);
    await signIn(user, FULL);
    expect(await shown(user)).toEqual({ name: 'Ігор Палига', avatarUrl: PHOTO });

    await signIn(user, withProfile({ name: 'Інше Ім’я', picture: `${PHOTO}-2` }));
    const expected = { name: 'Ігор Палига', avatarUrl: `${PHOTO}-2` };
    expect(await shown(user)).toEqual(expected);
    // Google не гарантує цих полів у кожній відповіді.
    await signIn(user);
    expect(await shown(user)).toEqual(expected);
  });

  it('підключення не змінює імені, а від’єднання прибирає лише фото', async () => {
    const user = await registered();
    await prisma.user.update({ where: { id: 1 }, data: { name: 'Моє ім’я' } });
    await link(user, FULL);
    expect(await shown(user)).toEqual({ name: 'Моє ім’я', avatarUrl: PHOTO });
    const login = await browser()('post', 'login', credentials);
    expect(login.body.user).toMatchObject({ name: 'Моє ім’я', avatarUrl: PHOTO });
    expect(login.body.user).not.toHaveProperty('passwordHash');

    await user('post', 'google/unlink', password);
    expect(await shown(user)).toEqual({ name: 'Моє ім’я', avatarUrl: null });
  });

  it('підключення заповнює порожнє ім’я', async () => {
    const user = await registered();
    await link(user, FULL);
    expect(await shown(user)).toEqual({ name: 'Ігор Палига', avatarUrl: PHOTO });
  });

  it.each([
    ['http://example.com/photo.jpg', ' '],
    ['javascript:alert(1)', 'x'.repeat(201)],
    [42, 42],
  ])('непридатні значення не заважають входу: %s', async (picture, name) => {
    const user = browser();
    expect((await signUp(user, withProfile({ picture, name }))).get('Location')).toBe('/goal');
    expect(await shown(user)).toEqual({ name: null, avatarUrl: null });
  });
});

it('без ключів Google повідомляє, що вхід недоступний, а решта працює', async () => {
  const plain = createApp({ prisma, appOrigin, jwtSecret });
  await createUser(prisma, credentials, 'USER');
  const cookie = await accessCookie(1);
  expect((await request(plain).get('/api/auth/google')).body).toEqual({ available: false });
  const status = await request(plain).get('/api/auth/google/link').set('Cookie', cookie);
  expect(status.body).toMatchObject({ available: false, linked: false });
  const post = (path: string) => request(plain).post(`/api/auth/${path}`).set('Origin', appOrigin);
  expect((await post('google/login')).body.error.code).toBe('GOOGLE_UNAVAILABLE');
  expect((await post('login').send(credentials)).status).toBe(200);
});

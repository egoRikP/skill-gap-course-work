import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import type { PrismaClient } from './generated/prisma/client.js';

const origin = 'http://localhost:3000';
let dir: string;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'skill-gap-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<title>Skill-Gap</title>');
  writeFileSync(join(dir, 'assets', 'app-1.js'), 'export {}');
  app = createApp({
    prisma: {} as PrismaClient,
    jwtSecret: 'x'.repeat(32),
    appOrigin: 'http://localhost:5173',
    frontend: { dir, origin },
  });
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('зібраний frontend', () => {
  it.each(['/', '/goal/roadmap', '/apiary'])('на адресу %s віддає сторінку', async (path) => {
    const response = await request(app).get(path);
    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>Skill-Gap</title>');
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('файли збірки кешує, а відсутній не підміняє сторінкою', async () => {
    const found = await request(app).get('/assets/app-1.js');
    expect(found.headers['cache-control']).toContain('immutable');
    expect((await request(app).get('/assets/app-2.js')).status).toBe(404);
  });

  it('невідомий маршрут API лишається JSON 404', async () => {
    const response = await request(app).get('/api/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('приймає запити, що змінюють стан, зі своєї адреси, але не з чужої', async () => {
    const send = (from: string) =>
      request(app).post('/api/auth/login').set('Origin', from).send({});
    expect((await send(origin)).status).toBe(400);
    expect((await send('https://evil.example')).status).toBe(403);
  });
});

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import type { PrismaClient } from './generated/prisma/client.js';

const appOrigin = 'http://localhost:5173';
// Ці запити мають завершитися до звернення до БД.
const app = createApp({ prisma: {} as PrismaClient, appOrigin, jwtSecret: 'x'.repeat(32) });

describe('API', () => {
  it('GET /api/health повертає стан ok', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('забороняє вбудовувати сторінки й вгадувати тип файлу', async () => {
    const { headers } = await request(app).get('/api/health');
    expect(headers['content-security-policy']).toBe("frame-ancestors 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-powered-by']).toBeUndefined();
  });

  it('невідомий маршрут повертає JSON 404', async () => {
    const response = await request(app).get('/api/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it.each([undefined, 'null', 'https://evil.example', `${appOrigin}.evil.example`])(
    'відхиляє POST з Origin %s',
    async (origin) => {
      const req = request(app).post('/api/auth/login');
      if (origin) req.set('Origin', origin);
      const response = await req.send({ email: 'a@example.com', password: 'password' });
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('INVALID_ORIGIN');
    },
  );

  it('некоректний JSON повертає 400 без внутрішніх подробиць', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Origin', appOrigin)
      .type('json')
      .send('{');
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'BAD_REQUEST', message: 'Не вдалося прочитати запит' },
    });
  });
});

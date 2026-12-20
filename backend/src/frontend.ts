import { join } from 'node:path';
import express, { Router } from 'express';

/** Файли зібраного frontend; решту адрес, крім API, обробляє маршрутизатор у браузері. */
export function serveFrontend(dir: string): Router {
  const router = Router();
  // Назви файлів збірки містять хеш вмісту, тому їх можна кешувати надовго.
  router.use('/assets', express.static(join(dir, 'assets'), { immutable: true, maxAge: '1y' }));
  router.use('/assets', (_req, _res, next) => next('router'));
  router.use(express.static(dir, { index: false }));
  router.get('/{*path}', (req, res, next) => {
    if (/^\/api(\/|$)/.test(req.path)) return next();
    res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dir });
  });
  return router;
}

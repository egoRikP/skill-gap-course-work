import express from 'express';
import { adminRoutes } from './admin/routes.js';
import type { GoogleConfig } from './auth/google.js';
import { authRoutes } from './auth/routes.js';
import { careerRoutes } from './career/routes.js';
import { diagnosticRoutes } from './diagnostics/routes.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { checkOrigin, handleError, notFound } from './http.js';
import { serveFrontend } from './frontend.js';
import { marketRoutes } from './market/routes.js';

export interface AppDeps {
  prisma: PrismaClient;
  /** Адреса frontend, наприклад http://localhost:5173. */
  appOrigin: string;
  /** Ключ підпису access-токенів. */
  jwtSecret: string;
  /** Без ключів Google доступний лише вхід за паролем. */
  google?: GoogleConfig | undefined;
  /** Зібраний frontend, який віддає сам backend; у розробці його замінює Vite. */
  frontend?: { dir: string; origin: string } | undefined;
  /** Кількість проксі перед сервером; без цього req.ip — адреса проксі, а не клієнта. */
  trustProxy?: number;
}

export function createApp(deps: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', deps.trustProxy ?? 0);
  // Сторінки не можна вбудувати в чужий сайт, а тип файлу браузер не вгадує.
  app.use((_req, res, next) => {
    res.set({
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(checkOrigin([deps.appOrigin, ...(deps.frontend ? [deps.frontend.origin] : [])]));
  // Адмінські запити самі читають тіло: файли імпорту більші за звичайне обмеження.
  app.use('/api/admin', adminRoutes(deps));
  app.use(express.json());
  app.use('/api/auth', authRoutes(deps));
  app.use('/api/market', marketRoutes(deps));
  app.use('/api/career', careerRoutes(deps));
  app.use('/api/diagnostics', diagnosticRoutes(deps));

  if (deps.frontend) app.use(serveFrontend(deps.frontend.dir));
  app.use(notFound);
  app.use(handleError);
  return app;
}

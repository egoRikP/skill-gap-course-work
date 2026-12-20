import express from 'express';
import { adminRoutes } from './admin/routes.js';
import { authRoutes } from './auth/routes.js';
import { careerRoutes } from './career/routes.js';
import { diagnosticRoutes } from './diagnostics/routes.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { checkOrigin, handleError, notFound } from './http.js';
import { marketRoutes } from './market/routes.js';

export interface AppDeps {
  prisma: PrismaClient;
  /** Адреса frontend, наприклад http://localhost:5173. */
  appOrigin: string;
}

export function createApp(deps: AppDeps) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(checkOrigin(deps.appOrigin));
  // Адмінські запити самі читають тіло: файли імпорту більші за звичайне обмеження.
  app.use('/api/admin', adminRoutes(deps));
  app.use(express.json());
  app.use('/api/auth', authRoutes(deps));
  app.use('/api/market', marketRoutes(deps));
  app.use('/api/career', careerRoutes(deps));
  app.use('/api/diagnostics', diagnosticRoutes(deps));

  app.use(notFound);
  app.use(handleError);
  return app;
}

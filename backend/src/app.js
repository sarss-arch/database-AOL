import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { query } from './db/pool.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth.routes.js';
import usersRoutes from './modules/users.routes.js';
import { masterRouters } from './modules/master.routes.js';
import projectsRoutes from './modules/projects.routes.js';
import schedulesRoutes from './modules/schedules.routes.js';
import { honors, invoices, payments } from './modules/finance.routes.js';
import dashboardRoutes from './modules/dashboard.routes.js';
import reportsRoutes from './modules/reports.routes.js';
import auditRoutes from './modules/audit.routes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin, credentials: false }));
  app.use(express.json({ limit: '100kb' }));
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  // Cek server dan koneksi database (tanpa login)
  app.get('/api/v1/health', async (req, res) => {
    const { rows } = await query('SELECT now() AS waktu_db, current_setting(\'server_version\') AS versi_postgres');
    res.json({ success: true, data: { status: 'ok', ...rows[0] } });
  });

  const api = express.Router();
  api.use('/auth', authRoutes);

  // Semua endpoint di bawah ini wajib login
  api.use(authenticate);
  api.use('/users', usersRoutes);
  for (const [path, router] of Object.entries(masterRouters)) api.use(path, router);
  api.use('/projects', projectsRoutes);
  api.use('/schedules', schedulesRoutes);
  api.use('/invoices', invoices);
  api.use('/payments', payments);
  api.use('/honors', honors);
  api.use('/dashboard', dashboardRoutes);
  api.use('/reports', reportsRoutes);
  api.use('/audit-logs', auditRoutes);

  app.use('/api/v1', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

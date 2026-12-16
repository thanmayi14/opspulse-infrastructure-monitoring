import express from 'express';
import cors from 'cors';
import User from './User.js';
import createAuthRouter from './authRoutes.js';

export function createApp({ UserModel = User, jwtSecret = process.env.JWT_SECRET } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', createAuthRouter({ UserModel, jwtSecret }));
  app.use((_req, res) => res.status(404).json({ message: 'Not found' }));
  app.use((error, _req, res, _next) => {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    res.status(status).json({
      message: status >= 500 ? 'Internal server error' : error.message,
    });
  });

  return app;
}


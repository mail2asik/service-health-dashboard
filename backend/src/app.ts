import express from 'express';
import { cleanupServiceUsage } from './cleanup.js';

export function createApp(serviceUsage: unknown) {
  const app = express();
  const dashboard = cleanupServiceUsage(serviceUsage);

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.get('/api/dashboard', (_request, response) => {
    response.json(dashboard);
  });

  return app;
}

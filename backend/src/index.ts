import { readFileSync } from 'node:fs';
import express from 'express';
import { z } from 'zod';
import { cleanupServiceUsage } from './cleanup.js';

const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
const app = express();
const dataPath = process.env.SERVICE_USAGE_PATH ?? new URL('../../data/service-usage.json', import.meta.url);
const dashboard = cleanupServiceUsage(JSON.parse(readFileSync(dataPath, 'utf8')));

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.get('/api/dashboard', (_request, response) => {
  response.json(dashboard);
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${port}`);
});

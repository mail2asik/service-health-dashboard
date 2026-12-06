import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { createApp } from './app.js';

const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
const dataPath = process.env.SERVICE_USAGE_PATH ?? new URL('../../data/service-usage.json', import.meta.url);
const app = createApp(JSON.parse(readFileSync(dataPath, 'utf8')));

app.listen(port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${port}`);
});

import express from 'express';
import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
const app = express();

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${port}`);
});

import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const record = {
  date: '2026-10-01',
  service: 'auth-api',
  region: 'ap-south-1',
  requests: 100,
  errors: 2,
  p95_ms: null,
  cost_usd: 3.5,
};

describe('backend API', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createApp([record, { ...record }]).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (!server?.listening) return;
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  it('GET /api/health returns a JSON health status', async () => {
    const response = await fetch(`${baseUrl}/api/health`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^application\/json\b/);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('GET /api/dashboard returns cleaned records and their issues', async () => {
    const response = await fetch(`${baseUrl}/api/dashboard`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^application\/json\b/);
    expect(await response.json()).toEqual({
      records: [record],
      issues: [
        { action: 'flagged', reason: 'Missing p95 latency', original: record, index: 0 },
        { action: 'dropped', reason: 'Duplicate daily record', original: record, index: 1 },
      ],
    });
  });
});

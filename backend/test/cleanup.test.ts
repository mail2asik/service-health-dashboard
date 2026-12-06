import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cleanupServiceUsage } from '../src/cleanup.js';

it('cleans the dashboard dataset and reports the original values', () => {
  const path = new URL('../../data/service-usage.json', import.meta.url);
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  const { records, issues } = cleanupServiceUsage(raw);

  expect(records).toHaveLength(239);
  expect(records.map(({ date }) => date)).toEqual(records.map(({ date }) => date).sort());
  expect(issues.map(({ action, index, original }) => ({ action, index, original }))).toEqual([
    { action: 'flagged', index: 37, original: raw[37] },
    { action: 'flagged', index: 66, original: raw[66] },
    { action: 'dropped', index: 90, original: raw[90] },
    { action: 'flagged', index: 113, original: raw[113] },
    { action: 'dropped', index: 151, original: raw[151] },
    { action: 'fixed', index: 203, original: raw[203] },
    { action: 'flagged', index: undefined, original: null },
  ]);
  expect(issues.every(({ reason }) => reason.length > 0)).toBe(true);
  expect(issues.at(-1)?.reason).toContain('web-gateway in ap-south-1 on 2026-10-19');
  expect(records).toContainEqual(raw[146]);
  expect(records).toContainEqual(raw[235]);
  expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(raw);
});

it('normalizes safe service names and reports invalid rows without modifying input', () => {
  const original = {
    date: '2026-10-01',
    service: 'Auth-API',
    region: 'ap-south-1',
    requests: 10,
    errors: 1,
    p95_ms: 89,
    cost_usd: 0,
  };
  const invalid = { ...original, errors: 11 };

  expect(cleanupServiceUsage([original, invalid])).toEqual({
    records: [{ ...original, service: 'auth-api' }],
    issues: [
      { action: 'dropped', reason: 'Invalid record: errors: Errors cannot exceed requests', original: invalid, index: 1 },
      { action: 'fixed', reason: 'Normalized service name to lowercase', original, index: 0 },
    ],
  });
  expect(original.service).toBe('Auth-API');
});

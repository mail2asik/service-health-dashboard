import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const recordSchema = z.strictObject({
  date: z.iso.date(),
  service: z.string().min(1),
  region: z.string().min(1),
  requests: z.int().nonnegative(),
  errors: z.int().nonnegative(),
  p95_ms: z.int().positive().nullable(),
  cost_usd: z.number(),
}).refine(({ requests, errors }) => errors <= requests, {
  path: ['errors'],
  message: 'Errors cannot exceed requests',
});

type UsageRecord = z.infer<typeof recordSchema>;

type Issue = {
  action: 'fixed' | 'dropped' | 'flagged';
  reason: string;
  original: unknown;
  index?: number;
};

function dailyKey({ date, service, region }: Pick<UsageRecord, 'date' | 'service' | 'region'>): string {
  return JSON.stringify([date, service, region]);
}

export function cleanupServiceUsage(input: unknown): { records: UsageRecord[]; issues: Issue[] } {
  const rows = z.array(z.unknown()).parse(input);
  const issues: Issue[] = [];
  const records: UsageRecord[] = [];
  const candidates = rows.flatMap((original, index) => {
    const result = recordSchema.safeParse(original);
    if (!result.success) {
      const details = result.error.issues
        .map(({ path, message }) => path.length ? `${path.join('.')}: ${message}` : message)
        .join('; ');
      issues.push({ action: 'dropped', reason: `Invalid record: ${details}`, original, index });
      return [];
    }

    const record = { ...result.data, service: result.data.service.toLowerCase() };
    return [{ record, original, index, serviceChanged: record.service !== result.data.service }];
  });

  const accepted = new Map<string, UsageRecord>();
  const canonicalKeys = new Set(candidates.filter((row) => !row.serviceChanged).map(({ record }) => dailyKey(record)));
  let latestDate = '';

  for (const { record, original, index, serviceChanged } of candidates) {
    const key = dailyKey(record);
    const existing = accepted.get(key);
    if (existing && JSON.stringify(existing) === JSON.stringify(record)) {
      issues.push({ action: 'dropped', reason: 'Duplicate daily record', original, index });
      continue;
    }
    if (serviceChanged && canonicalKeys.has(key)) {
      issues.push({ action: 'dropped', reason: 'Service name normalization collides with an existing daily record', original, index });
      continue;
    }
    if (existing) {
      issues.push({ action: 'dropped', reason: 'Conflicting daily record; retained the first accepted row', original, index });
      continue;
    }

    if (serviceChanged) {
      issues.push({ action: 'fixed', reason: 'Normalized service name to lowercase', original, index });
    }
    if (record.date < latestDate) {
      issues.push({ action: 'fixed', reason: 'Moved out-of-order record into chronological order', original, index });
    } else {
      latestDate = record.date;
    }
    if (record.p95_ms === null) {
      issues.push({ action: 'flagged', reason: 'Missing p95 latency', original, index });
    }
    if (record.cost_usd < 0) {
      issues.push({ action: 'flagged', reason: 'Negative cost; verify whether it is a credit or adjustment', original, index });
    }

    accepted.set(key, record);
    records.push(record);
  }

  const observedDates = new Set(records.map(({ date }) => date));
  const serviceRegions = new Map<string, { service: string; region: string }>();
  for (const { service, region } of records) {
    serviceRegions.set(JSON.stringify([service, region]), { service, region });
  }
  for (const date of observedDates) {
    for (const pair of serviceRegions.values()) {
      const expected = { date, ...pair };
      if (!accepted.has(dailyKey(expected))) {
        issues.push({ action: 'flagged', reason: `Missing daily record for ${expected.service} in ${expected.region} on ${date}`, original: null });
      }
    }
  }

  records.sort((first, second) => first.date.localeCompare(second.date));
  return { records, issues };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inputPath = process.argv[2] ?? new URL('../../data/service-usage.json', import.meta.url);
  const result = cleanupServiceUsage(JSON.parse(readFileSync(inputPath, 'utf8')));
  console.log(JSON.stringify(result, null, 2));
}

export type UsageRecord = {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
};

export type DashboardData = {
  records: UsageRecord[];
  issues: {
    action: 'fixed' | 'dropped' | 'flagged';
    reason: string;
    original: unknown;
    index?: number;
  }[];
};

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isUsageRecord(value: unknown): value is UsageRecord {
  return isObject(value)
    && typeof value.date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value.date)
    && Number.isFinite(Date.parse(value.date))
    && typeof value.service === 'string'
    && typeof value.region === 'string'
    && isNumber(value.requests)
    && isNumber(value.errors)
    && (value.p95_ms === null || isNumber(value.p95_ms))
    && isNumber(value.cost_usd);
}

function isIssue(value: unknown): value is DashboardData['issues'][number] {
  return isObject(value)
    && (value.action === 'fixed' || value.action === 'dropped' || value.action === 'flagged')
    && typeof value.reason === 'string'
    && 'original' in value
    && (value.index === undefined || (typeof value.index === 'number' && Number.isSafeInteger(value.index) && value.index >= 0));
}

export function isDashboardData(value: unknown): value is DashboardData {
  return isObject(value)
    && Array.isArray(value.records)
    && value.records.every(isUsageRecord)
    && Array.isArray(value.issues)
    && value.issues.every(isIssue);
}

function summarize(records: UsageRecord[]) {
  let requests = 0;
  let errors = 0;
  let cost = 0;
  let peakP95: number | null = null;
  for (const record of records) {
    requests += record.requests;
    errors += record.errors;
    cost += record.cost_usd;
    if (record.p95_ms !== null) {
      peakP95 = Math.max(peakP95 ?? 0, record.p95_ms);
    }
  }

  return { requests, rate: requests ? errors / requests * 100 : null, cost, peakP95 };
}

function difference(current: number | null, prior: number | null) {
  return current === null || prior === null ? null : current - prior;
}

function needsAttention(change: number | null, priorRate: number | null) {
  return change !== null && priorRate !== null && change >= 0.25 && change >= priorRate * 0.25;
}

function offsetDate(date: string, days: number) {
  const value = new Date(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export type DateRange = { from: string; to: string };

export function getDateBounds(records: UsageRecord[]) {
  if (!records.length) return null;
  const dates = records.map(({ date }) => date).sort();
  const earliest = dates[0];
  const latest = dates[dates.length - 1];
  const weekStart = offsetDate(latest, -6);

  return { earliest, latest, defaultRange: { from: weekStart < earliest ? earliest : weekStart, to: latest } };
}

export function getDashboard(records: UsageRecord[], service: string | null, range?: DateRange) {
  const bounds = getDateBounds(records);
  if (!bounds) return null;

  const { from: start, to: end } = range ?? bounds.defaultRange;
  if (start < bounds.earliest || end > bounds.latest || start > end) return null;

  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  if (!Number.isFinite(days)) return null;

  const priorStart = offsetDate(start, -days);
  const olderStart = offsetDate(priorStart, -days);
  const canCompare = priorStart >= bounds.earliest;
  const inRange = (row: UsageRecord) => row.date >= start && row.date <= end;
  const inPriorRange = (row: UsageRecord) => canCompare && row.date >= priorStart && row.date < start;
  const scope = records.filter((row) => service === null || row.service === service);
  const current = scope.filter(inRange);
  const prior = scope.filter(inPriorRange);
  const groups = new Map<string, UsageRecord[]>();
  for (const row of scope) {
    const key = JSON.stringify([row.service, row.region]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }

  const priorAlerts = new Set<string>();
  const rows = Array.from(groups.values()).flatMap((group) => {
    const recentRows = group.filter(inRange);
    const recent = summarize(recentRows);
    const previous = summarize(group.filter(inPriorRange));
    const change = difference(recent.rate, previous.rate);
    const older = summarize(group.filter((row) => row.date >= olderStart && row.date < priorStart));
    if (needsAttention(difference(previous.rate, older.rate), older.rate)) {
      priorAlerts.add(group[0].service);
    }

    if (!recentRows.length) return [];

    return [{
      service: group[0].service,
      region: group[0].region,
      ...recent,
      change,
      needsAttention: needsAttention(change, previous.rate),
    }];
  }).sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity) || a.service.localeCompare(b.service));

  const flagged = [...new Set(rows.filter((row) => row.needsAttention).map((row) => row.service))];
  const overall = summarize(current);
  const previous = summarize(prior);

  return {
    end,
    start,
    days,
    rows,
    flagged,
    overall,
    errorChange: difference(overall.rate, previous.rate),
    costChange: difference(current.length ? overall.cost : null, prior.length ? previous.cost : null),
    attentionChange: olderStart >= bounds.earliest && current.length > 0 && scope.some((row) => row.date >= olderStart && row.date < priorStart) && prior.length
      ? flagged.length - priorAlerts.size
      : null,
  };
}


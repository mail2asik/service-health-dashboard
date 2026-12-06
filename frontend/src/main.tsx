import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getDashboard, getDateBounds, isDashboardData, type DashboardData, type DateRange } from './dashboard';
import './styles.css';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const number = new Intl.NumberFormat('en-US');
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function signed(value: number | null, format: (amount: number) => string) {
  if (value === null) return 'Unavailable';
  if (value === 0) return format(0);
  return `${value < 0 ? '−' : '+'}${format(Math.abs(value))}`;
}

function rate(value: number | null) {
  return value === null ? '—' : `${value.toFixed(2)}%`;
}

function points(value: number) {
  return `${value.toFixed(2)} pp`;
}

function changeStyle(value: number | null) {
  if (value === null || value === 0) return '';
  return value > 0 ? 'increase' : 'decrease';
}

function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState('');
  const [selectedRange, setSelectedRange] = useState<DateRange>();

  useEffect(() => {
    const controller = new AbortController();
    async function loadDashboard() {
      try {
        const response = await fetch('/api/dashboard', {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setError(`Dashboard API returned HTTP ${response.status}. Refresh to try again.`);
          return;
        }

        const payload: unknown = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (!isDashboardData(payload)) {
          setError('Unexpected response from /api/dashboard. Check that the route reaches the dashboard backend.');
          return;
        }

        setData(payload);
      } catch {
        if (!controller.signal.aborted) setError('Couldn’t reach the dashboard API. Refresh to try again.');
      }
    }

    void loadDashboard();

    return () => controller.abort();
  }, []);

  const services = data ? [...new Set(data.records.map((row) => row.service))].sort() : [];
  const bounds = data ? getDateBounds(data.records) : null;
  const range = selectedRange ?? bounds?.defaultRange;
  const dashboard = data && range ? getDashboard(data.records, service || null, range) : null;
  const periodLabel = dashboard?.days === 1 ? 'day' : 'days';
  const priorLabel = `prior ${dashboard?.days} ${periodLabel}`;

  return (
    <main className="shell">
      <header className="header">
        <div>
          <h1>Service Health</h1>
          {dashboard && <p className="period">{date.format(new Date(dashboard.start))} – {date.format(new Date(dashboard.end))}</p>}
        </div>
        <div className="filters">
          <div className="filter">
            <label htmlFor="service">Service</label>
            <select id="service" value={service} onChange={(event) => setService(event.target.value)} disabled={!services.length}>
              <option value="">All services</option>
              {services.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
          {bounds && range && (
            <>
              <div className="filter">
                <label htmlFor="from">From</label>
                <input id="from" type="date" value={range.from} min={bounds.earliest} max={range.to || bounds.latest}
                  onChange={(event) => setSelectedRange({ ...range, from: event.target.value })} />
              </div>
              <div className="filter">
                <label htmlFor="to">To</label>
                <input id="to" type="date" value={range.to} min={range.from || bounds.earliest} max={bounds.latest}
                  onChange={(event) => setSelectedRange({ ...range, to: event.target.value })} />
              </div>
            </>
          )}
        </div>
      </header>

      {error && <p role="alert" className="panel">{error}</p>}
      {!error && !data && <p role="status" className="panel">Loading service health…</p>}
      {data && !bounds && <p className="panel">No service usage data is available.</p>}
      {bounds && !dashboard && <p role="status" className="panel">Choose valid From and To dates within the available data.</p>}
      {dashboard && !dashboard.rows.length && <p role="status" className="panel">No records match this service and date range.</p>}

      {dashboard && dashboard.rows.length > 0 && (
        <>
          {dashboard.flagged.length > 0 && (
            <div className="alert" role="status">
              <strong>{dashboard.flagged.length === 1 ? '1 service needs attention' : `${dashboard.flagged.length} services need attention`}</strong>
              <span>{dashboard.flagged.join(', ')} · Error rate increased versus the {priorLabel}.</span>
            </div>
          )}

          <section className="metrics" aria-label="Date range summary">
            <article className="panel metric">
              <h2>Overall error rate</h2>
              <strong>{rate(dashboard.overall.rate)}</strong>
              <p><span className={changeStyle(dashboard.errorChange)}>{signed(dashboard.errorChange, points)}</span> vs {priorLabel}</p>
            </article>
            <article className="panel metric">
              <h2>Services needing attention</h2>
              <strong>{dashboard.flagged.length}</strong>
              <p><span className={changeStyle(dashboard.attentionChange)}>{signed(dashboard.attentionChange, number.format)}</span> vs {priorLabel}</p>
            </article>
            <article className="panel metric">
              <h2>{dashboard.days}-day cost</h2>
              <strong>{dollars.format(dashboard.overall.cost)}</strong>
              <p><span className={changeStyle(dashboard.costChange)}>{signed(dashboard.costChange, dollars.format)}</span> vs {priorLabel}</p>
            </article>
          </section>

          <section className="panel performance" aria-labelledby="performance-heading">
            <div className="panel-header">
              <h2 id="performance-heading">Service performance</h2>
              <p>Largest error-rate increases first. An increase of at least 0.25 percentage points and 25% relative triggers an alert.</p>
            </div>
            <div className="table-scroll" role="region" aria-label="Service performance table" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Service</th><th scope="col">Status</th><th scope="col">Requests</th>
                    <th scope="col">Error rate</th><th scope="col" aria-sort="descending">Error-rate change</th>
                    <th scope="col">Peak daily p95</th><th scope="col">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.rows.map((row) => (
                    <tr key={JSON.stringify([row.service, row.region])}>
                      <th scope="row">{row.service}<span className="region">{row.region}</span></th>
                      <td><span className={`status ${row.needsAttention ? 'attention' : ''}`}>{row.needsAttention ? 'Needs attention' : row.change === null ? 'No comparison' : 'No alert'}</span></td>
                      <td>{number.format(row.requests)}</td>
                      <td>{rate(row.rate)}</td>
                      <td className={changeStyle(row.change)}>{signed(row.change, points)}</td>
                      <td>{row.peakP95 === null ? '—' : `${number.format(row.peakP95)} ms`}</td>
                      <td>{dollars.format(row.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {data && (
        <section className="panel quality" aria-labelledby="quality-heading">
          <div className="panel-header">
            <h2 id="quality-heading">Data quality</h2>
            <p>{data.issues.length} {data.issues.length === 1 ? 'issue' : 'issues'} across the full dataset</p>
          </div>
          {data.issues.length > 0 && (
            <ul>
              {data.issues.map((issue, index) => (
                <li key={index}>
                  <details>
                    <summary><span className={`issue-action ${issue.action}`}>{issue.action}</span> {issue.reason}</summary>
                    {issue.index !== undefined && <p>Source row {issue.index + 1}</p>}
                    {issue.original !== null && <pre>{JSON.stringify(issue.original, null, 2)}</pre>}
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Dashboard />);

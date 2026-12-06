# Service Health Dashboard

A morning dashboard for operations leads to spot service regressions, review costs, and inspect data-quality issues.

## How to run

From the repository root, start the development services with Docker Compose:

```sh
docker compose up
```

Open <http://localhost:5173>. Both services reload when their source changes. The backend loads `data/service-usage.json` at startup.

For production, ensure the external Docker network `shared-network` exists, then run:

```sh
docker compose -f docker-compose.prod.yml up -d --build
```

Point nginx at `http://service-health-dashboard:8080` when it runs on `shared-network`, or at `http://127.0.0.1:8080` when it runs on the host. Docker Compose uses built-in defaults. Copy `.env.example` to `.env` if you need to change them.

## How to test

Run the backend suite in Docker:

```sh
docker compose run --rm backend sh -c 'npm ci && npm test'
```

The suite checks the health and dashboard endpoints and verifies data cleanup and issue reporting.

## Dashboard usage

1. Choose **All services** or a specific service. Use **From** and **To** to select an inclusive date range. The dashboard defaults to the latest seven days in the dataset.
2. Scan the alert banner and the **Overall error rate**, **Services needing attention**, and **Cost** cards. Changes use the immediately preceding period of equal length.
3. Review the **Service performance** table. Rows with the largest error-rate increases appear first. A service triggers an alert when its error rate rises by at least 0.25 percentage points and 25% relative to the prior period.
4. Expand entries in **Data quality** to review cleanup decisions and original records where available. The panel covers the full dataset.

# Repository Guidelines

## Backend and source data

- `data/service-usage.json` contains daily metrics by service and region. `backend/src/index.ts` reads it at startup and passes it to the Express app in `backend/src/app.ts`. The backend holds the cleaned data in memory.
- Keep Zod validation and cleanup in `backend/src/cleanup.ts`. Each fixed or dropped row must produce an issue with a reason, the original value, and its zero-based source index. Preserve missing p95 values as `null`, flag negative costs for review, and flag missing daily records without filling them in.
- Keep `GET /api/health` returning `{"status":"ok"}` and `GET /api/dashboard` returning `{ records, issues }`. Run `npm run --silent --prefix backend cleanup` to inspect the cleanup output without editing the dataset.

## Dashboard

- `frontend/src/dashboard.ts` computes metrics. `frontend/src/main.tsx` renders the React UI, and `frontend/src/styles.css` handles responsive layout with plain CSS.
- Date selections are inclusive and default to the latest seven days in the dataset. Compare with the immediately preceding range of equal length. Calculate overall error rate as total errors divided by total requests.
- Rank service-region rows by the largest error-rate increase. The alert requires both a 0.25 percentage-point increase and a 25% relative increase. The Data quality panel covers the full dataset across filter selections.

## Running and checking changes

- `docker compose up` starts development with hot reload. Vite serves port `5173` and forwards `/api` to the backend on port `3000`.
- `docker compose -f docker-compose.prod.yml up -d --build` serves the production frontend on port `8080` and joins the external `shared-network`. The default frontend container name is `service-health-dashboard`. Use the root `.env.example` for optional Compose overrides.
- `npm test --prefix backend` runs the Vitest cleanup and HTTP endpoint tests. The HTTP tests bind a temporary loopback port. Build with `npm run build --prefix backend` and `npm run build --prefix frontend`.

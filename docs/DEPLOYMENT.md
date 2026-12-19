# Deployment and environment setup

This guide prepares separate Vercel, Render, Neon, Clerk, Groq, and Hindsight resources. The repository contains a Render Blueprint at `render.yaml`; no cloud resources are created by it until an operator imports and deploys it. Never put production secrets in Git or `NEXT_PUBLIC_*` variables.

## Local development

1. Copy the root `.env.example` to `.env` and set a local PostgreSQL password. Keep the file ignored.
2. Run `docker compose up -d postgres` or set `DATABASE_URL` to a Neon connection string accepted by SQLAlchemy's asyncpg driver.
3. In `backend/`, create/activate a Python 3.11+ virtual environment, run `pip install -e '.[dev]'`, then `alembic upgrade head` and `uvicorn app.main:app --reload`.
4. In `frontend/`, run `npm ci`, copy `frontend/.env.example` to `.env.local`, set the Clerk publishable key and API base URL, then run `npm run dev`.
5. Use Clerk development credentials. For extraction, configure `GROQ_API_KEY`. For real Retain/Recall/Reflect, configure `HINDSIGHT_API_KEY` and `HINDSIGHT_BASE_URL`.

The development API docs are at `http://localhost:8000/docs`; health endpoints are listed in `docs/API.md`.

## Production resources

### Neon

- Create an isolated production project and database. Choose a region close to the API service.
- Copy the pooled or direct URL from Neon and use the SQLAlchemy asyncpg-compatible URL in Render's `DATABASE_URL` secret. Preserve TLS requirements and verify `/api/v1/health/database` after deployment.
- Back up the database and establish retention/restore procedures before onboarding real customer data.

### Render API

1. Import the repository as a Render Blueprint using the root `render.yaml`.
2. Set the `sync: false` values in the Render dashboard. Set `DATABASE_URL`, a single exact production `API_CORS_ORIGINS` origin, Clerk values, Groq, and Hindsight credentials.
3. Set `CLERK_AUTHORIZED_PARTIES` to the exact frontend origin(s) that issue tokens. Avoid wildcard origins.
4. The service runs Alembic migrations as a pre-deploy step and uses `/health` for its liveness check. The Blueprint selects a paid single-instance service and mounts a private persistent disk for uploads. Render pre-deploy commands require an eligible paid service plan; verify the plan before import.
5. The persistent upload disk is single-instance storage. Keep one API instance while using it. Before scaling the service horizontally, replace this storage with private object storage and add malware scanning and retention cleanup.

### Vercel frontend

1. Import the same Git repository as a separate Vercel project and set the project Root Directory to `frontend`. Vercel's monorepo workflow supports separate projects per directory ([Vercel monorepo docs](https://vercel.com/docs/monorepos)).
2. Set `NEXT_PUBLIC_API_BASE_URL=https://<render-api-host>/api/v1` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` in the Vercel project.
3. Set `CLERK_SECRET_KEY` as a server-side Vercel environment secret for Clerk's Next.js server integration. Never prefix it with `NEXT_PUBLIC_`.
4. Use the same custom frontend origin in Render `API_CORS_ORIGINS`, backend `CLERK_AUTHORIZED_PARTIES`, and Clerk's allowed origins/redirect URLs. Add only deliberate preview origins to preview configuration.
5. Deploy a preview first, then verify sign-in, organization selection, API access, file upload, and logout before promoting production.

### Clerk, Groq, and Hindsight

- Create separate development and production credentials. Configure Clerk organizations, production domains, and the session JWT issuer/JWKS URL.
- Keep `GROQ_API_KEY` and `HINDSIGHT_API_KEY` only in Render environment secrets. Configure a structured-output-capable Groq model available to the account.
- Limit Hindsight key access as narrowly as the provider supports. Hindsight credentials are server-only; per-deal isolation is enforced by server-owned bank IDs.
- Confirm provider billing, rate limits, key rotation, and revocation procedures.

## Live provider integration tests

The default test suite uses isolated SDK doubles and does not make provider calls. To run the opt-in real API checks against Groq and Hindsight, use dedicated test credentials and explicitly set `RUN_PROVIDER_LIVE_TESTS=1`, `GROQ_API_KEY`, and/or `HINDSIGHT_API_KEY` in a private shell. Run `cd backend && .venv/bin/pytest -q app/tests/test_live_providers.py`. The Hindsight test creates a uniquely named temporary bank, exercises create/retain/recall/reflect, then deletes it in a `finally` block. Provider credits may be consumed. Never use production keys for this test.

## Verification commands

From `backend/`: `.venv/bin/ruff check app`, `.venv/bin/ruff format --check app`, `.venv/bin/pytest -q`, and `.venv/bin/alembic upgrade head --sql`.

From `frontend/`: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`, `npx playwright install chromium`, and `npm run test:e2e`.

Deployment is complete only after successful provider configuration, production migration, live health checks, authenticated smoke tests, and user-visible validation. Repository configuration alone is not evidence of deployment.

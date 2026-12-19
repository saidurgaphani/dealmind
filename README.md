# DealMind

**The AI deal intelligence agent that remembers every conversation.**

DealMind helps B2B sales teams capture customer interactions, build persistent deal memory, and prepare evidence-grounded next steps.

## Repository layout

- frontend/ — Next.js App Router, TypeScript, Tailwind CSS, and the typed API client.
- backend/ — FastAPI, Pydantic settings, async SQLAlchemy, and Alembic.
- docs/ — agent workflow and repository conventions.
- Root Markdown and SQL files — product requirements, architecture, implementation plan, and initial database design.

PostgreSQL is intended to own transactional data. Hindsight is the memory layer. LLM calls stay on the backend. AI claims and external-facing text require human review. The current foundation does not simulate these integrations: Clerk, Groq, Hindsight, and CRM workflows are not wired yet.

## Requirements

- Node.js 22 or newer and npm.
- Python 3.11 or newer.
- Docker Compose for the optional local PostgreSQL container, or a reachable PostgreSQL/Neon database.

## Local setup

1. Copy .env.example to .env and replace the local database password placeholder with a strong local-only value. Keep .env private; it is ignored by Git.
2. For local PostgreSQL, start the database with docker compose up -d postgres. The Compose file reads POSTGRES_DB, POSTGRES_USER, and POSTGRES_PASSWORD from .env. Make the credentials in DATABASE_URL match. To use Neon, set DATABASE_URL to its PostgreSQL connection URL; the backend normalizes postgresql:// to the async asyncpg driver.
3. Install and start the frontend from frontend/: run npm ci and npm run dev. Set NEXT_PUBLIC_API_BASE_URL in the shell or frontend environment to the API origin plus /api/v1; it defaults to http://localhost:8000/api/v1.
4. In a second terminal, from backend/, create a virtual environment with python3 -m venv .venv, activate it, install with pip install -e '.[dev]', then run uvicorn app.main:app --reload.

Backend settings read backend/.env or the root .env. The health URLs are http://localhost:8000/health, http://localhost:8000/api/v1/health, and http://localhost:8000/api/v1/health/database.

The frontend can run without credentials and shows API/database readiness. Database readiness returns 503 database_not_configured until DATABASE_URL is present and reachable; it does not report a fake success.

## Configuration

The root .env.example contains variable names and local placeholders. Configure each integration only in an ignored local environment file or deployment secret store:

- Database: DATABASE_URL, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD.
- CORS and logs: API_CORS_ORIGINS (comma-separated exact origins), LOG_LEVEL.
- Frontend: NEXT_PUBLIC_API_BASE_URL.
- Future Clerk setup: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, CLERK_JWKS_URL.
- Future model and memory setup: GROQ_API_KEY, GROQ_MODEL, HINDSIGHT_API_KEY, HINDSIGHT_BASE_URL.

Never put a secret in a NEXT_PUBLIC_ variable. Production CORS should list only deployed frontend origins. Wildcard origins are rejected.

## Quality checks

Run from frontend/: npm run lint, npm run format:check, npm run typecheck, and npm run build.
Run from backend/: pytest, ruff check app, and ruff format --check app.

## Phase 0 status and boundaries

Implemented: monorepo baseline, environment-based settings, explicit CORS allow list, typed frontend API client, async database engine lifecycle, request IDs, JSON request logs, consistent HTTP/validation/server error envelopes, root and versioned health routes, real SELECT 1 database health check, Alembic async environment, local PostgreSQL Compose service, and backend health tests.

Not yet implemented: Clerk authentication/organization authorization, transactional models and migrations, CRM endpoints, uploads, extraction, review, Hindsight operations, Groq calls, or briefings. Integration SDKs are deliberately not installed until their clients are implemented. The database health check is verifiable with PostgreSQL credentials; no credentials are committed.

## Product and technical documents

- [Product Requirements](PRD.md)
- [System Architecture](ARCHITECTURE.md)
- [Database Schema](DATABASE_SCHEMA.sql)
- [Agent Workflow](docs/AGENT_WORKFLOW.md)
- [Implementation Plan](IMPLEMENTATION_PLAN.md)
- [Repository Structure](docs/REPOSITORY_STRUCTURE.md)

# DealMind

DealMind is a multi-tenant CRM for B2B sales teams. The foundation includes Clerk authentication, customer and deal management, and a dashboard backed by PostgreSQL. Conversation Intelligence adds private transcript ingestion, Groq extraction, and a human approval workflow.

## Repository layout

- `frontend/` — Next.js App Router, TypeScript, Tailwind CSS, Clerk, and CRM screens.
- `backend/` — FastAPI, async SQLAlchemy, Alembic, Pydantic schemas, Clerk JWT verification, CRM and conversation APIs.
- `docs/` — project documentation and agent workflow.
- Root Markdown and SQL files — product requirements, architecture, plan, and initial data model.

PostgreSQL owns transactional data. The frontend never chooses an organization scope: the API verifies the Clerk session, confirms organization membership, and resolves the local tenant before querying CRM data. A composite foreign key also prevents a deal from referencing a customer in a different tenant.

Conversation analysis calls Groq directly when `GROQ_API_KEY` is configured. It uses structured JSON output, validates each insight with Pydantic, and rejects evidence excerpts that do not appear in the source transcript. Insights remain pending until a user approves them. Approval is saved in PostgreSQL before an attempt to retain the approved insight in Hindsight. A missing provider key returns a clear configuration error and preserves the transactional record for retry.

## Interactive browser demo

On the landing page, turn on **Demo mode** and choose **Open interactive demo**, **Demo sign in**, or **Demo sign up**. The demo opens a seeded Acme Technologies workspace and exercises customer/deal management, notes and TXT/MD uploads, review and approval, per-deal demo memory, briefing comparison, objection suggestions, editable follow-up drafts, and outcome capture. Demo profile and workspace data stay in the browser's local storage; **no Clerk, backend, Groq, Neon, Hindsight, or email service is called**. The demo extraction, Retain, Recall, Reflect, briefing, and outcome-memory actions are explicitly simulated and must not be presented as live provider results. Use **Reset** in the demo header to restore the sample workspace. Demo PDF/DOCX parsing is not included; those formats use the connected backend workflow.

## Requirements

- Node.js 22+ and npm.
- Python 3.11+.
- Docker Compose for local PostgreSQL, or a reachable PostgreSQL/Neon database.
- A Clerk development or production instance with organizations enabled.
- A Groq API key to run live conversation extraction (the CRM and upload workflows can run without it).

## Local setup

1. Copy `.env.example` to `.env`. Set a private database password and real Clerk secret key, issuer, and JWKS URL. Keep `.env` private; it is ignored by Git. Create `frontend/.env.local` from `frontend/.env.example`; keep `CLERK_SECRET_KEY` server-only and never rename it with a `NEXT_PUBLIC_` prefix.
2. Start local PostgreSQL with `docker compose up -d postgres`, or configure `DATABASE_URL` with your Neon PostgreSQL connection URL. The backend normalizes `postgresql://` to SQLAlchemy's async `asyncpg` driver.
3. In `backend/`, create a virtual environment, activate it, install dependencies with `pip install -e '.[dev]'`, and apply the schema with `alembic upgrade head`.
4. Run the API from `backend/` with `uvicorn app.main:app --reload`.
5. In `frontend/`, install with `npm ci` and run `npm run dev`. Open `/sign-up`, create an account, then create or select an organization in the dashboard.

The backend verifies session JWT signatures using the configured Clerk JWKS URL and checks issuer, expiry, not-before, subject, and authorized party. On first access to a tenant, it confirms the user’s membership with Clerk’s Backend API before mirroring the organization, user, and membership into PostgreSQL. This first-use step requires `CLERK_SECRET_KEY`.

The API health URLs are `http://localhost:8000/health`, `/api/v1/health`, and `/api/v1/health/database`. Database health returns 503 when the database is missing or unreachable.

Deal/customer deletion attempts to remove associated Hindsight banks before deleting PostgreSQL records, then removes private local transcript files. If provider deletion fails, the record is preserved and the API returns a retryable error. Production settings require database, Clerk, Groq, and Hindsight credentials and HTTPS origins. See the [API reference](docs/API.md), [deployment guide](docs/DEPLOYMENT.md), and [Acme demo script](docs/HACKATHON_DEMO.md).

## Conversation intelligence

On a deal detail page, add manual notes or upload a TXT, MD, PDF, or DOCX transcript (maximum 10 MB). The backend validates extension and MIME type, extracts text, and stores the uploaded original under a generated opaque filename in `PRIVATE_UPLOAD_DIR`, outside the frontend's public directory. The private directory and file permissions are restricted; no public file URL is created or returned. For deployed environments, mount a durable private volume at this path and restrict access to the API service.

The API offers `POST /api/v1/deals/{id}/interactions` for notes and files, plus list/detail, process/retry, insight edit, approve, and reject endpoints. A processing attempt is recorded in `integration_jobs`; duplicate concurrent processing is rejected, completed processing is idempotent, and failed attempts can be retried. Users review each insight separately. Only approved insights are eligible for Hindsight Retain.

Set `GROQ_API_KEY` and optionally `GROQ_MODEL` in the private root `.env` to enable analysis. Set `HINDSIGHT_API_KEY` and `HINDSIGHT_BASE_URL=https://api.hindsight.ai` for persistent deal memory. The default model is `openai/gpt-oss-120b`, which currently supports Groq strict structured outputs. Groq model availability can change; set `GROQ_MODEL` to an enabled structured-output model for your account. No credentials are bundled in the repository.

## Hindsight memory

DealMind uses the official [Hindsight Python SDK](https://docs.hindsight.ai/cloud/python-sdk/)'s asynchronous operations: `acreate_bank`, `aretain`, `arecall`, `areflect`, and `alist_memories`. PostgreSQL remains the transactional source of truth. The backend assigns one stable server-generated Hindsight bank ID per deal, persists it in `deals.hindsight_bank_id`, and never accepts a bank ID from a request. Authenticated organization and deal scopes are applied before any provider call. Retain uses documented [source metadata and document IDs](https://docs.hindsight.ai/cloud/retain/); direct [Recall](https://docs.hindsight.ai/cloud/recall/) returns stored memories, while [Reflect](https://docs.hindsight.ai/cloud/reflect/) synthesizes an answer with source references.

Approving an insight attempts Retain after committing the approval. Only approved insights are selected; content includes customer, deal, interaction, event date, category, and explicit/inferred classification. Hindsight metadata stores source insight and interaction IDs, while a stable document ID makes retries idempotent. Operation history records provider state and sanitized errors. Retries are limited to three attempts. A failed provider request does not undo approval, and Memory Center provides a retry action.

The deal page's Memory Center displays memory activity, provider memory results, categories, timestamps, source interaction IDs, and failures. Direct Recall is for retrieving matching sourced memory records. Reflect is a separate synthesis over accumulated memory and may include `based_on` source references; it is used for briefings rather than replacing direct evidence. Both views label Hindsight content as historical and show current stage, status, and amount separately from memory.

## Deal Intelligence

The deal detail page includes meeting preparation, objection handling, and follow-up drafting. `POST /api/v1/deals/{id}/briefing` gathers organization-scoped CRM data, interaction summaries, approved insights, and deal-specific Hindsight Recall before calling Groq. The output is structured and every claim or suggestion includes a source type, source ID, excerpt, classification, and uncertainty field. The API checks cited excerpts against the supplied context and rejects unsupported citations. If memory is disabled, empty, or unavailable, the response states that and continues with the remaining verified PostgreSQL context.

Objection recommendations (`POST` and `GET /api/v1/deals/{id}/recommendations`) are saved with rationale, evidence, and uncertainties. Follow-up drafts use `POST /api/v1/deals/{id}/follow-up-draft`: an empty request generates and saves a draft; sending `draft_id` and edited `content` saves user edits; setting `regenerate: true` regenerates an existing draft. The frontend supports editing and copying. There is no email delivery integration or automatic send action.

The meeting briefing endpoint defaults to memory mode. For the Acme demo, send `{ "mode": "latest_interaction_only" }` to get a baseline built from current CRM data and only the newest interaction, with older interaction records, approved insight records, Hindsight memory, and cross-deal outcome aggregates excluded. Generate another briefing with `{ "mode": "memory" }` to include the deal's own Recall plus tenant-scoped outcome analytics. Both responses label their mode and memory disclosure.

Groq strict JSON Schema output uses the chat completions `response_format` contract and the default `openai/gpt-oss-120b` model. [Groq documents the supported strict-mode models and schema constraints](https://console.groq.com/docs/structured-outputs). The application performs Pydantic validation and evidence validation after generation because schema compliance does not guarantee factual support. A missing `GROQ_API_KEY` returns 503; no generated response is substituted. If Hindsight Recall fails, the briefing returns a clear memory-unavailable disclosure rather than treating memory as empty or inventing history.

The Acme Technologies test creates an Acme customer and deal, adds a discovery conversation, processes and approves a supported requirement, then verifies the objection recommendation uses the prior conversation's evidence. Provider generation is injected in automated tests; it verifies the grounding and workflow, not live Groq or Hindsight behavior. Live provider verification requires credentials.

The automated Acme Technologies example creates a fictional deal, processes a conversation with the initial pricing objection, budget approval requirement, implementation support preference, stakeholder decision criteria, and one unreviewed fact, then retains only the four approved insights. It exercises a later Recall query (“What was the initial pricing objection?”) and Reflect. Those tests use an isolated SDK test double; they do not claim to verify a live provider response. To see live Recall results, configure the private Hindsight credentials and run the same deal workflow in the app.

## Outcomes and analytics

Deals close through `POST /api/v1/deals/{id}/outcomes`, which writes one immutable outcome (`won`, `lost`, or `no_decision`) to PostgreSQL and updates the deal status in the same transaction. Won/lost deal status changes through the general CRM update endpoint are rejected so closure cannot skip outcome capture. The API then retains a concise outcome summary and up to 20 human-approved insights from that same deal in its existing Hindsight bank. Failed Retain leaves the PostgreSQL outcome intact and can be retried with `POST /api/v1/deals/{id}/outcomes/{outcome_id}/retain`; retries use a stable document ID and are bounded by the existing integration job policy.

The dashboard endpoints `/api/v1/dashboard/metrics`, `/pipeline`, and `/activity` query tenant-scoped PostgreSQL records. Pipeline value includes only open deals. Conversion rate is won / (won + lost), excluding no-decision outcomes. Average deal value covers all closed outcomes and uses final value when recorded, otherwise the deal amount. “Follow-ups due” is based on open `follow_up_tasks` whose due timestamp has passed; tasks are created and managed on an open deal. Recent activity contains real interactions, outcome records, and due tasks.

Outcome-derived recommendation context is a set of anonymized category counts calculated from other closed deals in the same organization. The context never includes another deal’s Hindsight memories, customer identifiers, or verbatim outcome text. Categories with fewer than three observed outcomes are labeled anecdotal examples; counts of three or more are labeled recurring patterns, with an explicit warning that correlation does not establish causation. Direct Hindsight Recall remains confined to the active deal’s bank. Tests cover a closed Acme deal retained in its own bank, an isolated second organization, and a later recommendation grounded in same-organization aggregate evidence. These checks use an SDK test double; live Hindsight and production PostgreSQL validation require configured credentials.

## Environment variables

See `.env.example` for the full list. The main settings are:

- Database: `DATABASE_URL`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`.
- Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWKS_URL`, `CLERK_ISSUER`, `CLERK_AUTHORIZED_PARTIES`.
- API: `API_CORS_ORIGINS`, `NEXT_PUBLIC_API_BASE_URL`, `LOG_LEVEL`.
- Conversation analysis and upload storage: `GROQ_API_KEY`, `GROQ_MODEL`, `PRIVATE_UPLOAD_DIR`, `MAX_UPLOAD_BYTES`.
- Persistent deal memory: `HINDSIGHT_API_KEY`, `HINDSIGHT_BASE_URL`.

Never put a secret in a `NEXT_PUBLIC_` variable. Production CORS and authorized-party settings must list only the deployed frontend origin(s). Wildcard CORS is rejected.

## Verification

From `backend/`: `pytest`, `ruff check app`, and `ruff format --check app`.

From `frontend/`: `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm run build`.

Automated backend tests cover CRM CRUD and tenant isolation, JWT signature/issuer/expiry checks, role-gated deletion, note creation, TXT/DOCX uploads, MIME and malformed-document rejection, retries without Groq credentials, extraction/evidence validation, individual approval/rejection, deal-scoped memory, outcome learning scopes, database-backed analytics, Acme recommendations, and draft isolation. Tests use SQLite and provider doubles except for the opt-in live-provider tests. Frontend lint, formatting, type checking, and production build are available from `frontend/`; Playwright exercises the responsive landing page, demo sign-in/sign-up, local CRM workflows, insight approval, demo memory, briefing, follow-up editing, and outcome capture. Authenticated browser workflow tests against live credentials remain outstanding. Alembic migrations can be previewed from `backend/` with `alembic upgrade head --sql`. Live Neon, Clerk, Groq, Hindsight, and cloud deployment require private credentials and are not verified by the local suite.

## Project documents

- [API Reference](docs/API.md)
- [Deployment and Environment Setup](docs/DEPLOYMENT.md)
- [Hackathon Demo Script](docs/HACKATHON_DEMO.md)
- [Product Requirements](PRD.md)
- [System Architecture](ARCHITECTURE.md)
- [Database Schema](DATABASE_SCHEMA.sql)
- [Agent Workflow](docs/AGENT_WORKFLOW.md)
- [Implementation Plan](IMPLEMENTATION_PLAN.md)
- [Repository Structure](docs/REPOSITORY_STRUCTURE.md)

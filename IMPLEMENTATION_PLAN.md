# DealMind — Implementation Plan

## Delivery strategy

Build the smallest complete vertical slice first: create a deal → add interaction → approve insights → retain in Hindsight → request briefing → recall prior information. Only then add polish and secondary dashboard features.

## Phase 0 — Project setup

Deliverables:
- New GitHub repository `dealmind`.
- Monorepo with `frontend/`, `backend/`, `docs/`, and root README.
- `.env.example` files with variable names only.
- GitHub Actions baseline.
- Branch protection and basic PR checks.

Tasks:
- Create Next.js TypeScript app with Tailwind.
- Create FastAPI app with settings, health endpoint and API version prefix.
- Configure Neon development database.
- Configure Clerk development application and sign-in flow.
- Create Hindsight Cloud organization/bank and API key.
- Configure Groq API key.
- Add Alembic and SQLAlchemy 2.x.

Exit criteria:
- Frontend loads.
- Backend `/health` responds.
- Backend connects to Neon.
- Clerk-protected test endpoint verifies identity.
- Backend can create a test Hindsight bank and perform retain/recall.

## Phase 1 — Data and authorization

Tasks:
- Implement organizations, users and organization memberships.
- Implement Clerk webhook or just-in-time user sync; verify webhook signatures if webhooks are used.
- Implement tenant-scoped repository helpers.
- Add customer and deal CRUD.
- Add migrations and seed script.
- Add authorization tests for cross-organization access.

Exit criteria:
- A user can create a customer and deal.
- User cannot access another organization's records by changing UUIDs.

## Phase 2 — Interaction ingestion

Tasks:
- Manual notes form.
- File upload endpoint for `.txt`, `.md`, `.pdf`, `.docx`.
- Private file storage abstraction.
- Text extraction service.
- Interaction status lifecycle.
- Structured LLM extraction with Pydantic validation.
- Insight review/edit/approve/reject UI.
- Retry failed extraction.

Exit criteria:
- Manual and uploaded transcript paths produce the same normalized interaction pipeline.
- Every extracted insight includes evidence and confidence.
- User approval is required before memory retention.

## Phase 3 — Hindsight memory

Tasks:
- Hindsight client wrapper with one reusable client per app lifecycle.
- Per-deal bank provisioning.
- Bank mission and directives.
- Retain approved interaction summaries/facts.
- Recall endpoint and memory activity UI.
- Idempotency jobs and retry.
- Add integration tests using a dedicated Hindsight test bank.

Exit criteria:
- Approved facts appear in the correct bank.
- Recall retrieves a prior objection for a later query.
- Retain failures do not lose the PostgreSQL record.
- No cross-tenant memory access.

## Phase 4 — Deal intelligence

Tasks:
- Briefing endpoint.
- Recall relevant memories before generation.
- Optional Reflect synthesis with fallback to Recall + LLM.
- Structured briefing response schema.
- Evidence/provenance panel.
- Follow-up draft generation.
- Outcome capture and outcome retention.

Exit criteria:
- Briefing references at least one relevant earlier interaction in the demo.
- Unknown information is explicitly marked unknown.
- Follow-up is editable and never sent automatically.

## Phase 5 — Product UX and quality

Tasks:
- Overview dashboard and SQL-backed metrics.
- Deal list and filters.
- Deal detail timeline.
- Memory Activity view.
- Loading, error, empty and retry states.
- Responsive layouts and accessibility pass.
- Seed realistic demo data.

Exit criteria:
- Core demo can be completed without developer tools.
- UI displays partial failures honestly.
- All important flows have automated tests.

## Phase 6 — Hackathon packaging

Tasks:
- Run end-to-end demo rehearsal.
- Capture no-memory vs memory-enabled comparison.
- Record 2–3 minute demo video.
- Finish README with setup, architecture, screenshots and limitations.
- Prepare article, social post and video content deliverables from the official content guide.
- Document Hindsight operations and show memory bank evidence in demo.

Exit criteria:
- Clean clone and setup instructions work.
- Demo is repeatable.
- No secrets or private customer data are committed.

## Suggested priority order

P0: auth + tenant isolation, customer/deal CRUD, manual interaction, extraction, approval, retain, recall, briefing.  
P1: transcript uploads, outcome retention, memory activity panel, dashboard.  
P2: Reflect, manager analytics, export, additional file formats.

## Testing checklist

- Unit: extraction schema, prompt assembly, tenant authorization, status transitions.
- Integration: Neon repositories, Clerk token verification, Hindsight retain/recall, file parsing.
- E2E: create customer/deal, add note, approve facts, generate briefing, record outcome.
- Security: cross-tenant access, malicious transcript text, upload validation, secret exposure.
- Reliability: provider timeout, rate limit, malformed JSON, duplicate retry, no-memory fallback.

## Environment variables

Frontend:
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY` (server-only where needed by Next.js)
- `NEXT_PUBLIC_API_BASE_URL`

Backend:
- `DATABASE_URL`
- `CLERK_ISSUER` / Clerk JWKS configuration as required by chosen verification library
- `CLERK_SECRET_KEY` only if required for server-side Clerk API calls
- `HINDSIGHT_API_KEY`
- `HINDSIGHT_BASE_URL=https://api.hindsight.ai`
- `GROQ_API_KEY`
- `GROQ_MODEL`
- `FILE_STORAGE_BUCKET` and storage credentials
- `MAX_UPLOAD_MB=10`
- `CORS_ORIGINS`

Never commit actual values. Confirm exact Clerk JWT verification settings against current Clerk docs during implementation.

## Definition of done

A feature is done only when it has:
- authorization and tenant scoping;
- request/response validation;
- database migration if needed;
- loading/error/empty UI states;
- logs without sensitive payloads;
- automated tests;
- updated README or API docs.

# DealMind API

The FastAPI service exposes OpenAPI at `/openapi.json` and Swagger UI at `/docs` in development. All `/api/v1` business routes require a Clerk session JWT in `Authorization: Bearer <token>`. The server resolves the active Clerk organization and checks its local membership; clients do not submit a trusted organization ID. Responses use the common `{ "error": { "code", "message", "request_id", "details" } }` envelope for errors.

## Health

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | No | Liveness check |
| GET | `/api/v1/health` | No | Versioned liveness check |
| GET | `/api/v1/health/database` | No | Database connectivity; returns 503 if missing or unavailable |

## CRM and dashboard

| Method | Route | Purpose |
| --- | --- | --- |
| POST, GET | `/api/v1/customers` | Create/list tenant customers; list supports search, pagination, sort |
| GET, PATCH, DELETE | `/api/v1/customers/{customer_id}` | Read/update/delete a customer; delete removes its deal banks first |
| POST, GET | `/api/v1/deals` | Create/list tenant deals; list supports search, stage/status filters, pagination, sort |
| GET, PATCH, DELETE | `/api/v1/deals/{deal_id}` | Read/update/delete a deal; status closure uses outcomes; delete removes its bank first |
| GET | `/api/v1/dashboard/metrics` | PostgreSQL-backed headline metrics |
| GET | `/api/v1/dashboard/pipeline` | Open pipeline grouped by stage |
| GET | `/api/v1/dashboard/activity` | Recent interactions, outcomes, and overdue follow-up tasks |

Deleting a deal or customer with an associated Hindsight bank requires working Hindsight credentials. If provider deletion fails, the API preserves the PostgreSQL record and returns 503 so the operation can be retried. A 404 from Hindsight during deletion is treated as an already-completed deletion.

## Interactions and review

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/v1/deals/{deal_id}/interactions` | JSON manual notes or multipart transcript upload (TXT, MD, PDF, DOCX; max 10 MB) |
| GET | `/api/v1/deals/{deal_id}/interactions` | List a deal's interactions |
| GET | `/api/v1/interactions/{interaction_id}` | Read one interaction |
| POST | `/api/v1/interactions/{interaction_id}/process` | Run/retry extraction with Groq |
| GET | `/api/v1/interactions/{interaction_id}/insights` | List extracted insights |
| PATCH | `/api/v1/insights/{insight_id}` | Edit pending insight content/evidence |
| POST | `/api/v1/insights/{insight_id}/approve` | Approve insight and attempt Retain |
| POST | `/api/v1/insights/{insight_id}/reject` | Reject insight |

The original interaction is committed before Groq processing. Missing credentials or invalid model output returns a clear failure and leaves the source interaction available for retry. Only approved insights can enter Hindsight.

## Memory and intelligence

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/v1/deals/{deal_id}/memories` | Stored deal memories and operation history |
| POST | `/api/v1/deals/{deal_id}/memories/retain` | Retain all or selected approved insight IDs |
| POST | `/api/v1/deals/{deal_id}/memories/recall` | Direct historical-memory retrieval for this deal |
| POST | `/api/v1/deals/{deal_id}/memories/reflect` | Memory synthesis with returned provenance where available |
| GET | `/api/v1/memory/activity` | Organization-scoped Hindsight activity |
| POST | `/api/v1/deals/{deal_id}/briefing` | Generate a memory briefing (default) or a `latest_interaction_only` baseline |
| POST, GET | `/api/v1/deals/{deal_id}/recommendations` | Generate/list objection responses with evidence |
| POST | `/api/v1/deals/{deal_id}/follow-up-draft` | Generate, edit, regenerate, or read a saved draft; never sends email |

Briefing JSON body is optional and defaults to `{ "mode": "memory" }`. Set `{ "mode": "latest_interaction_only" }` to exclude older interactions, approved insight records, Hindsight memories, and cross-deal outcome aggregates for the hackathon baseline. Both modes still use current CRM fields. The response labels the selected mode and its memory disclosure.

## Outcomes and follow-ups

| Method | Route | Purpose |
| --- | --- | --- |
| POST, GET | `/api/v1/deals/{deal_id}/outcomes` | Capture/list one outcome (won, lost, no decision) |
| POST | `/api/v1/deals/{deal_id}/outcomes/{outcome_id}/retain` | Retry outcome Retain |
| POST, GET | `/api/v1/deals/{deal_id}/follow-ups` | Create/list due tasks |
| PATCH | `/api/v1/follow-ups/{task_id}` | Reopen, complete, or cancel a task |

Dashboard metric definitions are in the root README. Test coverage and the live-provider opt-in procedure are in `docs/DEPLOYMENT.md`.

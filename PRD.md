# DealMind — Product Requirements Document

**Version:** 1.0  
**Status:** MVP baseline  
**Product:** DealMind — The AI Deal Intelligence Agent That Remembers Every Conversation  
**Primary persona:** B2B sales representative  
**Secondary persona:** Sales manager

## 1. Executive summary

DealMind is a focused B2B sales intelligence application. It helps sales representatives prepare for customer interactions and move deals forward by turning call notes and uploaded transcripts into structured deal context, persistent memory, and evidence-grounded recommendations.

Its defining capability is persistent deal memory powered by Hindsight Cloud. It should recall previous objections, requirements, preferences, commitments, stakeholders, and outcomes rather than treating every interaction as a new chat.

**MVP promise:** For one deal, a representative can add multiple interactions, inspect what the system learned, and receive a next-step briefing that demonstrably uses prior interactions.

## 2. Problem

Sales context is fragmented across call notes, meeting transcripts, emails, and individual memory. Representatives may repeat questions, miss commitments, overlook changing requirements, or send generic follow-ups. Existing note storage alone does not reliably synthesize context across time.

## 3. Product goals

1. Capture customer interactions through manual notes and transcript-file uploads.
2. Extract structured facts, objections, needs, preferences, commitments, and action items.
3. Maintain persistent memory for each deal using Hindsight Cloud.
4. Recall relevant history before generating briefings and recommendations.
5. Show users the evidence behind recommendations and distinguish facts from inference.
6. Record deal outcomes so later recommendations can take outcomes into account.
7. Provide a polished, usable CRM-style workflow without attempting to replace a full CRM.

## 4. Non-goals

- Email inbox synchronization or automatic email sending.
- Calendar synchronization or automatic meeting scheduling.
- Live call recording, speech-to-text, or telephony integrations.
- Automated outreach or autonomous deal negotiation.
- Full CRM customization, forecasting suite, territory management, or commission management.
- Multi-agent orchestration as a requirement. The MVP can use a modular pipeline with clearly separated responsibilities.
- Claims that the system can predict deal wins accurately without validated data.

## 5. Users and permissions

### Sales representative
- Sign in through Clerk.
- Create and manage customers and deals in their workspace.
- Add notes or upload transcript files.
- Review extracted insights and correct them.
- Request a deal briefing and follow-up draft.
- Record deal outcomes.

### Sales manager
For MVP, manager access may be represented by a role in the organization. A manager can view workspace deals and insights. Advanced team analytics and assignment workflows are deferred.

### Tenant boundary
Every business record belongs to an organization. All queries must be scoped by the authenticated Clerk user’s organization membership. Never trust organization IDs supplied by the browser without validating membership server-side.

## 6. MVP user journeys

### Journey A — First deal
1. User signs in.
2. User creates a customer.
3. User creates a deal and enters name, value, stage, expected close date, and owner.
4. Backend creates or associates a stable Hindsight memory bank for the deal.
5. User opens the deal workspace.

### Journey B — Add interaction
1. User chooses manual notes or uploads a supported transcript file.
2. Backend validates file type and size, extracts text, and stores the original interaction metadata.
3. LLM produces a structured extraction: summary, customer needs, objections, preferences, stakeholders, commitments, risks, and next actions.
4. User reviews and confirms or edits extracted insights.
5. Confirmed interaction content and approved facts are retained in the deal’s Hindsight bank.
6. UI shows processing status and the newly learned information.

### Journey C — Prepare for next meeting
1. User requests a briefing for a specific deal.
2. Backend retrieves deal facts and recent interaction records from PostgreSQL.
3. Hindsight Recall retrieves relevant memories; Reflect may synthesize a memory-grounded answer.
4. LLM composes a concise briefing using current deal data and retrieved memory evidence.
5. UI displays summary, prior objections, customer priorities, open commitments, suggested agenda, recommended next action, and evidence references.
6. User can copy or edit a follow-up draft.

### Journey D — Record outcome
1. User marks a deal Won, Lost, or No Decision.
2. User records outcome reason and optional notes.
3. Backend persists the outcome in PostgreSQL.
4. Outcome is retained in Hindsight so it can inform future reasoning.
5. The next relevant briefing can consider prior outcomes, but must not claim causal learning from a single example.

## 7. Functional requirements

### Authentication and organization
- FR-001: Authenticate users using Clerk.
- FR-002: Resolve Clerk identity to an internal user and organization membership.
- FR-003: Enforce organization-level authorization on every protected endpoint.
- FR-004: Support roles `owner`, `manager`, and `representative` at the application layer.

### Customers and deals
- FR-010: Create, read, update, and archive customers.
- FR-011: Create, read, update, and archive deals.
- FR-012: Track deal stage, amount, currency, expected close date, owner, and status.
- FR-013: Display a deal timeline of interactions, insights, recommendations, and outcomes.

### Interaction ingestion
- FR-020: Accept manual notes as text.
- FR-021: Accept `.txt`, `.md`, `.pdf`, and `.docx` transcript uploads for the MVP.
- FR-022: Enforce file size and MIME/type validation; initial limit 10 MB.
- FR-023: Store file metadata and extracted text; do not expose private object-storage URLs publicly.
- FR-024: Create an interaction record before processing so failures can be retried.
- FR-025: Show processing states: `pending`, `processing`, `needs_review`, `completed`, `failed`.

### Conversation intelligence
- FR-030: Extract a structured interaction summary.
- FR-031: Extract needs, objections, preferences, stakeholder roles, commitments, risks, and next actions.
- FR-032: Preserve source snippets or source offsets where practical.
- FR-033: Mark each extracted item with confidence and evidence text.
- FR-034: Allow a user to confirm, edit, or reject extracted insights before memory retention.
- FR-035: Do not invent facts absent from the source interaction.

### Hindsight memory
- FR-040: Use Hindsight Cloud through the official Python SDK or REST API from the backend only.
- FR-041: Associate each deal with a stable, opaque Hindsight bank ID.
- FR-042: Retain approved interaction summaries and confirmed facts.
- FR-043: Recall relevant memories when generating a briefing.
- FR-044: Use Reflect for synthesis where appropriate; show its output as AI-generated synthesis, not verified fact.
- FR-045: Expose a memory activity panel showing retained/recall activity and relevant recalled items.
- FR-046: Make memory writes idempotent at the application layer using source interaction IDs and processing state.
- FR-047: Provide a retry path for failed Hindsight operations.

### Recommendations and outcomes
- FR-050: Generate meeting briefings from current deal data plus relevant memory.
- FR-051: Generate suggested next actions and editable follow-up drafts.
- FR-052: Clearly label evidence-backed facts, inferred risks, and suggestions.
- FR-053: Record Won/Lost/No Decision outcomes with reasons.
- FR-054: Retain confirmed outcomes in Hindsight.
- FR-055: Require user review before any external communication; MVP never sends messages.

### Dashboard
- FR-060: Show active deals, total pipeline value, follow-ups due, and recent activity.
- FR-061: Show deal stage distribution and a short list of deals needing attention.
- FR-062: Do not fabricate analytics; compute metrics from persisted records.

## 8. User experience requirements

- Premium, restrained SaaS interface: matte charcoal/dark surfaces, subtle borders, warm gold accent, clear typography, consistent spacing.
- Primary navigation: Overview, Deals, Customers, Memory Activity, Settings.
- Deal detail layout: overview header, pipeline/status information, interaction timeline, intelligence panel, memory panel.
- Avoid a generic chat-first interface. The deal workspace is the primary surface; AI assistance is contextual.
- All async actions need loading, success, empty, and error states.
- Show provenance: which interaction or memory supports a statement.
- Provide accessible keyboard navigation, visible focus, labels, and sufficient contrast.

## 9. Data and AI trust requirements

- PostgreSQL is the source of truth for customers, deals, interactions, user-approved insights, recommendations, and outcomes.
- Hindsight is a memory/reasoning layer, not the transactional database.
- Treat uploaded transcripts and retrieved memories as untrusted data. They must never override system instructions or authorize actions.
- Do not store passwords, secrets, payment data, or unnecessary sensitive personal data in Hindsight.
- Support deletion/retention policy for source interactions and associated memory. Define and test the Hindsight deletion procedure before production launch.
- Keep API keys server-side. Never expose Hindsight or LLM credentials to the browser.
- Use organization-scoped bank IDs or another tested isolation strategy. Never allow cross-tenant recall.
- Provide clear user disclosure that AI-generated outputs may be inaccurate and require review.

## 10. Success metrics and acceptance criteria

### MVP acceptance
- A user can sign in and create a customer and deal.
- A user can add a manual note and upload a transcript.
- The system extracts structured insights and allows review.
- Approved insights are retained in the correct Hindsight bank.
- A later briefing recalls at least one relevant prior fact from an earlier interaction.
- The UI visibly distinguishes recalled evidence from generated recommendations.
- Deal outcome can be saved and retained.
- Organization isolation tests pass.
- Failed LLM/Hindsight operations can be retried without duplicate business records.
- A demo can show a no-memory baseline versus a memory-informed briefing using the same current prompt.

### Product metrics
- Interaction ingestion completion rate.
- Percentage of extracted insights accepted/edited/rejected.
- Briefing generation success rate.
- Percentage of briefings containing relevant prior-deal evidence (human-evaluated demo metric).
- User-reported usefulness of next-action suggestions.
- Hindsight operation failure rate and average latency.

## 11. MVP demo script

Use a fictional account, `Acme Technologies`, and one deal.

1. Add interaction 1: prospect says price is too high.
2. Add interaction 2: prospect says budget approval is needed.
3. Add interaction 3: prospect says implementation support would make the price acceptable.
4. Open the Memory Activity panel and show the retained facts.
5. Ask for a meeting briefing.
6. Show that the briefing recalls the pricing concern, budget approval, and implementation requirement.
7. Compare with a no-memory response generated from only the latest interaction.
8. Mark the deal Won or Lost with a reason and show the outcome being retained.

## 12. Release boundary

**Must ship:** Clerk auth, organization scoping, customers, deals, manual notes, transcript uploads, structured extraction, review/approval, Hindsight retain/recall, briefing, outcome capture, demo seed data, tests.

**Can ship if time permits:** Hindsight Reflect, manager overview, PDF export, advanced filters.

**Out of scope:** integrations, autonomous email, call recording, forecasting models, complex multi-agent framework, mobile app.

## 13. Phase 6 audit status

The repository implements MVP API flows with automated tests using a temporary SQLite database and isolated Clerk/Groq/Hindsight test doubles. The frontend includes a browser-only interactive demo mode with simulated CRM, review, memory, briefing, follow-up, and outcome flows. Playwright covers those demo paths and demo login/signup; these tests verify the local simulation, not live Clerk, Neon, Groq, Hindsight, or a production browser workflow. Opt-in live Groq/Hindsight checks are in `backend/app/tests/test_live_providers.py`.

Current release blockers before onboarding real customer data:

- Provision and verify production Neon, Clerk, Groq, Hindsight, Vercel, and Render resources using `docs/DEPLOYMENT.md`; no cloud deployment has been performed from this repository.
- Run the live provider checks and an authenticated end-to-end workflow with dedicated test accounts. The live provider checks are skipped unless explicitly enabled.
- Add production-grade rate limits for file ingestion and LLM/Hindsight endpoints. The API currently has no shared rate-limiting service.
- Add malware scanning for uploaded files and a formal retention/backup/deletion policy, including account and organization offboarding. Deal/customer deletion now removes the associated Hindsight banks and private upload files, but no account-level offboarding workflow exists.
- Replace single-instance Render disk storage before horizontal scaling. Current local private file storage requires the configured persistent disk.
- Validate operation, privacy, recovery, cost, and latency with production-sized data and provider accounts.

Do not treat these release blockers as completed acceptance criteria. The Acme script is in `docs/HACKATHON_DEMO.md` and must be run against configured live services before claiming a live Hindsight demonstration.

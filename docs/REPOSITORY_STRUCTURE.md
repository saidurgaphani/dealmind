# DealMind — Suggested Repository Structure

```text
dealmind/
├── README.md
├── PRD.md
├── ARCHITECTURE.md
├── IMPLEMENTATION_PLAN.md
├── DATABASE_SCHEMA.sql
├── .gitignore
├── .env.example
├── docker-compose.yml                 # optional local dependencies only
├── docs/
│   ├── AGENT_WORKFLOW.md
│   ├── API_CONTRACTS.md
│   ├── SECURITY.md
│   ├── DEMO_SCRIPT.md
│   └── decisions/
│       ├── 0001-modular-monolith.md
│       └── 0002-one-hindsight-bank-per-deal.md
├── frontend/
│   ├── package.json
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   ├── middleware.ts                  # Clerk route protection as appropriate
│   └── src/
│       ├── app/
│       │   ├── (auth)/
│       │   │   ├── sign-in/[[...sign-in]]/page.tsx
│       │   │   └── sign-up/[[...sign-up]]/page.tsx
│       │   ├── (dashboard)/
│       │   │   ├── layout.tsx
│       │   │   ├── overview/page.tsx
│       │   │   ├── customers/page.tsx
│       │   │   ├── deals/page.tsx
│       │   │   ├── deals/[dealId]/page.tsx
│       │   │   ├── memory/page.tsx
│       │   │   └── settings/page.tsx
│       │   ├── layout.tsx
│       │   └── globals.css
│       ├── components/
│       │   ├── layout/
│       │   ├── dashboard/
│       │   ├── customers/
│       │   ├── deals/
│       │   ├── interactions/
│       │   ├── intelligence/
│       │   └── ui/
│       ├── features/
│       │   ├── customers/
│       │   ├── deals/
│       │   ├── interactions/
│       │   ├── briefings/
│       │   └── memory/
│       ├── lib/
│       │   ├── api-client.ts
│       │   ├── auth.ts
│       │   └── validators/
│       ├── hooks/
│       └── types/
└── backend/
    ├── pyproject.toml
    ├── alembic.ini
    ├── alembic/
    │   ├── env.py
    │   └── versions/
    ├── app/
    │   ├── main.py
    │   ├── core/
    │   │   ├── config.py
    │   │   ├── logging.py
    │   │   ├── security.py
    │   │   └── errors.py
    │   ├── api/
    │   │   └── v1/
    │   │       ├── router.py
    │   │       └── routes/
    │   │           ├── auth.py
    │   │           ├── customers.py
    │   │           ├── deals.py
    │   │           ├── interactions.py
    │   │           ├── briefings.py
    │   │           ├── memories.py
    │   │           ├── outcomes.py
    │   │           └── dashboard.py
    │   ├── db/
    │   │   ├── base.py
    │   │   ├── session.py
    │   │   └── models/
    │   ├── schemas/
    │   ├── repositories/
    │   ├── services/
    │   │   ├── customer_service.py
    │   │   ├── deal_service.py
    │   │   ├── interaction_service.py
    │   │   ├── document_service.py
    │   │   ├── extraction_service.py
    │   │   ├── briefing_service.py
    │   │   ├── outcome_service.py
    │   │   └── dashboard_service.py
    │   ├── agents/
    │   │   ├── conversation_analyst.py
    │   │   ├── deal_intelligence.py
    │   │   ├── outcome_learner.py
    │   │   ├── prompts/
    │   │   └── schemas/
    │   ├── integrations/
    │   │   ├── hindsight/
    │   │   │   ├── client.py
    │   │   │   ├── banks.py
    │   │   │   ├── retain.py
    │   │   │   ├── recall.py
    │   │   │   └── reflect.py
    │   │   ├── llm/
    │   │   │   └── groq_client.py
    │   │   └── storage/
    │   ├── jobs/
    │   └── tests/
    │       ├── unit/
    │       ├── integration/
    │       └── e2e/
    └── scripts/
        ├── seed_demo.py
        └── create_demo_bank.py
```

## Structure rules

- Keep route handlers thin: parse request, authorize, call service, return schema.
- Put business logic in services and persistence in repositories.
- Keep Hindsight SDK calls behind `integrations/hindsight`; do not call Hindsight directly from routes.
- Keep prompts versioned in `agents/prompts`.
- Keep all Pydantic request/response models in `schemas` or feature-local schema modules.
- Use Alembic as the only schema migration mechanism.
- Keep uploaded files private and outside the public frontend directory.

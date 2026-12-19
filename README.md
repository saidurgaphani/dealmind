# DealMind

**The AI Deal Intelligence Agent That Remembers Every Conversation.**

DealMind helps B2B sales teams capture customer interactions, build persistent deal memory, and prepare evidence-grounded next steps.

## MVP stack

- Next.js + TypeScript + Tailwind CSS
- FastAPI + SQLAlchemy + Alembic
- Neon PostgreSQL
- Clerk authentication
- Hindsight Cloud
- Groq LLM provider

## Core vertical slice

Create customer and deal → add meeting notes/transcript → extract insights → review/approve → retain in Hindsight → recall prior context → generate briefing → record outcome.

## Documentation

- [Product Requirements](PRD.md)
- [System Architecture](ARCHITECTURE.md)
- [Database Schema](DATABASE_SCHEMA.sql)
- [Agent Workflow](docs/AGENT_WORKFLOW.md)
- [Implementation Plan](IMPLEMENTATION_PLAN.md)
- [Repository Structure](docs/REPOSITORY_STRUCTURE.md)

## Important boundaries

PostgreSQL is the transactional source of truth. Hindsight is the long-term memory layer. AI outputs are suggestions and require human review. No messages are sent automatically.

## Status

Foundation scaffold is in place. See `frontend/` and `backend/` for the Next.js and FastAPI applications. External services require local environment values; see `.env.example`.

## Run locally

1. Copy `.env.example` to `.env` and fill in service credentials as they become available.
2. Start the frontend from `frontend/` with `npm install` and `npm run dev`.
3. Start the API from `backend/` with `python -m venv .venv`, activate it, `pip install -e .`, then `uvicorn app.main:app --reload`.
4. Check `http://localhost:8000/health` and `http://localhost:8000/api/v1/health` for API status.

The API health routes do not require external credentials. Database, Clerk, Groq, and Hindsight connections will be enabled as their credentials and provider configuration are supplied.

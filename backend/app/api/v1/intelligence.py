import logging
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import AuthContext, get_current_auth
from app.core.config import get_settings
from app.db.models import Customer, Deal, DealRecommendation, FollowUpDraft
from app.db.session import get_db_session
from app.schemas.intelligence import (
    BriefingRead,
    BriefingRequest,
    FollowUpDraftRead,
    FollowUpDraftRequest,
    ObjectionRequest,
    RecommendationRead,
)
from app.services.deal_intelligence import (
    IntelligenceUnavailable,
    UnsupportedEvidence,
    generate_briefing,
    generate_follow_up,
    generate_objection,
    load_context,
)

router = APIRouter()
Db = Annotated[AsyncSession, Depends(get_db_session)]
Auth = Annotated[AuthContext, Depends(get_current_auth)]
logger = logging.getLogger("dealmind.intelligence_api")


async def _deal_customer(db: AsyncSession, deal_id: UUID, organization_id: UUID):
    row = await db.execute(
        select(Deal, Customer)
        .join(Customer, Customer.id == Deal.customer_id)
        .where(Deal.id == deal_id, Deal.organization_id == organization_id)
    )
    pair = row.first()
    if not pair:
        raise HTTPException(404, "Deal not found")
    return pair[0], pair[1]


def _generation_error(exc: Exception):
    if isinstance(exc, IntelligenceUnavailable):
        raise HTTPException(503, str(exc)) from exc
    if isinstance(exc, UnsupportedEvidence):
        raise HTTPException(502, "Generated intelligence failed evidence validation") from exc
    logger.warning("deal_intelligence.unexpected_failure", extra={"error_type": type(exc).__name__})
    raise HTTPException(502, "Could not generate grounded deal intelligence") from exc


@router.post("/deals/{deal_id}/briefing", response_model=BriefingRead)
async def create_briefing(
    deal_id: UUID,
    db: Db,
    auth: Auth,
    body: BriefingRequest | None = None,
):
    deal, customer = await _deal_customer(db, deal_id, auth.organization_id)
    settings = get_settings()
    mode = body.mode if body else "memory"
    latest_only = mode == "latest_interaction_only"
    context = await load_context(
        db,
        deal,
        customer,
        settings,
        "Meeting briefing: requirements objections preferences stakeholders commitments risks and next actions",
        include_memory=not latest_only,
        latest_interaction_only=latest_only,
    )
    try:
        result, model = await generate_briefing(context, settings)
    except Exception as exc:  # noqa: BLE001 - translate provider, validation, and SDK failures.
        _generation_error(exc)
    if latest_only:
        disclosure = "Comparison baseline: current CRM facts and the latest interaction only; persistent memory and older interactions were excluded."
    elif not context.memory_available:
        disclosure = "Hindsight memory could not be retrieved; this briefing uses CRM and interaction data only."
    elif not deal.hindsight_bank_id:
        disclosure = (
            "No deal memory bank is enabled; this briefing uses CRM and interaction data only."
        )
    elif not context.memories:
        disclosure = "No relevant recalled memories were returned; this briefing uses CRM and interaction data only."
    else:
        disclosure = "Hindsight memory was recalled for this deal and is included with its evidence references."
    return {
        "deal_id": deal.id,
        "customer_name": customer.name,
        "briefing": result,
        "memory_available": context.memory_available,
        "mode": mode,
        "memory_disclosure": disclosure,
        "generated_at": datetime.now(UTC),
        "model": model,
    }


@router.post("/deals/{deal_id}/recommendations", response_model=RecommendationRead, status_code=201)
async def create_recommendation(deal_id: UUID, body: ObjectionRequest, db: Db, auth: Auth):
    deal, customer = await _deal_customer(db, deal_id, auth.organization_id)
    settings = get_settings()
    context = await load_context(db, deal, customer, settings, body.objection)
    try:
        result, _model = await generate_objection(context, body.objection, settings)
    except Exception as exc:  # noqa: BLE001 - translate provider, validation, and SDK failures.
        _generation_error(exc)
    row = DealRecommendation(
        organization_id=auth.organization_id,
        deal_id=deal.id,
        created_by=auth.user_id,
        objection=body.objection,
        response=result.response,
        rationale=result.rationale,
        evidence=[ref.model_dump() for ref in result.evidence],
        uncertainties=result.uncertainties,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


@router.get("/deals/{deal_id}/recommendations", response_model=list[RecommendationRead])
async def list_recommendations(deal_id: UUID, db: Db, auth: Auth):
    await _deal_customer(db, deal_id, auth.organization_id)
    return (
        await db.scalars(
            select(DealRecommendation)
            .where(
                DealRecommendation.deal_id == deal_id,
                DealRecommendation.organization_id == auth.organization_id,
            )
            .order_by(DealRecommendation.created_at.desc())
            .limit(100)
        )
    ).all()


@router.post("/deals/{deal_id}/follow-up-draft", response_model=FollowUpDraftRead)
async def follow_up_draft(deal_id: UUID, body: FollowUpDraftRequest, db: Db, auth: Auth):
    deal, customer = await _deal_customer(db, deal_id, auth.organization_id)
    if body.draft_id:
        row = await db.scalar(
            select(FollowUpDraft).where(
                FollowUpDraft.id == body.draft_id,
                FollowUpDraft.deal_id == deal.id,
                FollowUpDraft.organization_id == auth.organization_id,
            )
        )
        if not row:
            raise HTTPException(404, "Draft not found")
        if body.content is not None and not body.regenerate:
            row.content = body.content
            await db.commit()
            await db.refresh(row)
            return row
        if not body.regenerate:
            return row
    settings = get_settings()
    context = await load_context(
        db, deal, customer, settings, "Follow-up email and recent customer commitments"
    )
    try:
        result, _model = await generate_follow_up(context, body.recipient_name, settings)
    except Exception as exc:  # noqa: BLE001 - translate provider, validation, and SDK failures.
        _generation_error(exc)
    if body.draft_id:
        row.content = result.content
        row.evidence = [ref.model_dump() for ref in result.evidence]
    else:
        row = FollowUpDraft(
            organization_id=auth.organization_id,
            deal_id=deal.id,
            created_by=auth.user_id,
            content=result.content,
            evidence=[ref.model_dump() for ref in result.evidence],
        )
        db.add(row)
    await db.commit()
    await db.refresh(row)
    return row

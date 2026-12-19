import logging
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import AuthContext, get_current_auth
from app.core.config import get_settings
from app.db.models import Customer, Deal, DealOutcome, FollowUpTask, IntegrationJob
from app.db.session import get_db_session
from app.schemas.outcomes import (
    DealOutcomeCreate,
    DealOutcomeRead,
    FollowUpTaskCreate,
    FollowUpTaskPatch,
    FollowUpTaskRead,
)
from app.services.memory import MemoryUnavailable, retain_deal_outcome

router = APIRouter()
Db = Annotated[AsyncSession, Depends(get_db_session)]
Auth = Annotated[AuthContext, Depends(get_current_auth)]
logger = logging.getLogger("dealmind.outcomes")


async def _deal_customer(db: AsyncSession, deal_id: UUID, organization_id: UUID):
    row = await db.execute(
        select(Deal, Customer.name)
        .join(Customer, Customer.id == Deal.customer_id)
        .where(Deal.id == deal_id, Deal.organization_id == organization_id)
    )
    result = row.first()
    if result is None:
        raise HTTPException(404, "Deal not found")
    return result[0], result[1]


def _summary(body: DealOutcomeCreate, deal_name: str, customer_name: str) -> str:
    fields = [f"{customer_name} — {deal_name} outcome: {body.outcome}.", f"Reason: {body.reason}"]
    if body.customer_feedback:
        fields.append(f"Customer feedback: {body.customer_feedback}")
    if body.final_deal_value is not None:
        fields.append(f"Final deal value: {body.final_deal_value}")
    if body.winning_factors:
        fields.append("Winning factors: " + "; ".join(body.winning_factors))
    if body.lost_reasons:
        fields.append("Lost reasons: " + "; ".join(body.lost_reasons))
    if body.competitor_involvement:
        fields.append(f"Competitor involvement: {body.competitor_involvement}")
    fields.append("This is one recorded deal outcome and is anecdotal evidence by itself.")
    return " ".join(fields)


async def _read_outcome(db: AsyncSession, outcome: DealOutcome) -> dict:
    job = await db.scalar(
        select(IntegrationJob).where(
            IntegrationJob.organization_id == outcome.organization_id,
            IntegrationJob.job_type == "hindsight_outcome_retain",
            IntegrationJob.dedupe_key == f"memory:outcome:{outcome.id}",
        )
    )
    if job is None:
        job = await db.scalar(
            select(IntegrationJob)
            .where(
                IntegrationJob.organization_id == outcome.organization_id,
                IntegrationJob.deal_id == outcome.deal_id,
                IntegrationJob.job_type == "hindsight_bank_provision",
            )
            .order_by(IntegrationJob.created_at.desc())
        )
    row = DealOutcomeRead.model_validate(outcome).model_dump()
    row["memory_status"] = job.status if job else "not_started"
    row["memory_error"] = job.error_message if job else None
    return row


@router.post("/deals/{deal_id}/outcomes", response_model=DealOutcomeRead, status_code=201)
async def record_outcome(deal_id: UUID, body: DealOutcomeCreate, db: Db, auth: Auth):
    deal, customer_name = await _deal_customer(db, deal_id, auth.organization_id)
    if deal.status != "open":
        raise HTTPException(409, "Only open deals can be closed with an outcome")
    row = DealOutcome(
        organization_id=auth.organization_id,
        deal_id=deal.id,
        outcome=body.outcome,
        reason=body.reason,
        customer_feedback=body.customer_feedback,
        final_deal_value=body.final_deal_value,
        winning_factors=body.winning_factors,
        lost_reasons=body.lost_reasons,
        competitor_involvement=body.competitor_involvement,
        summary=_summary(body, deal.name, customer_name),
        recorded_by=auth.user_id,
    )
    deal.status = body.outcome
    if body.outcome == "won":
        deal.stage = "closed_won"
        if body.final_deal_value is not None:
            deal.amount = body.final_deal_value
    elif body.outcome == "lost":
        deal.stage = "closed_lost"
    db.add(row)
    await db.commit()
    await db.refresh(row)

    try:
        await retain_deal_outcome(
            db,
            deal=deal,
            customer_name=customer_name,
            outcome=row,
            settings=get_settings(),
        )
    except MemoryUnavailable:
        logger.warning(
            "deal_outcome.memory_deferred",
            extra={"deal_id": str(deal.id), "outcome_id": str(row.id)},
        )
    return await _read_outcome(db, row)


@router.get("/deals/{deal_id}/outcomes", response_model=list[DealOutcomeRead])
async def list_outcomes(deal_id: UUID, db: Db, auth: Auth):
    await _deal_customer(db, deal_id, auth.organization_id)
    rows = (
        await db.scalars(
            select(DealOutcome)
            .where(
                DealOutcome.deal_id == deal_id,
                DealOutcome.organization_id == auth.organization_id,
            )
            .order_by(DealOutcome.recorded_at.desc())
        )
    ).all()
    return [await _read_outcome(db, row) for row in rows]


@router.post("/deals/{deal_id}/outcomes/{outcome_id}/retain", response_model=DealOutcomeRead)
async def retry_outcome_retain(deal_id: UUID, outcome_id: UUID, db: Db, auth: Auth):
    deal, customer_name = await _deal_customer(db, deal_id, auth.organization_id)
    outcome = await db.scalar(
        select(DealOutcome).where(
            DealOutcome.id == outcome_id,
            DealOutcome.deal_id == deal.id,
            DealOutcome.organization_id == auth.organization_id,
        )
    )
    if outcome is None:
        raise HTTPException(404, "Outcome not found")
    try:
        await retain_deal_outcome(
            db,
            deal=deal,
            customer_name=customer_name,
            outcome=outcome,
            settings=get_settings(),
        )
    except MemoryUnavailable:
        pass
    return await _read_outcome(db, outcome)


@router.post("/deals/{deal_id}/follow-ups", response_model=FollowUpTaskRead, status_code=201)
async def create_follow_up(deal_id: UUID, body: FollowUpTaskCreate, db: Db, auth: Auth):
    deal, _customer_name = await _deal_customer(db, deal_id, auth.organization_id)
    if deal.status != "open":
        raise HTTPException(409, "Follow-ups can only be scheduled for open deals")
    row = FollowUpTask(
        organization_id=auth.organization_id,
        deal_id=deal.id,
        created_by=auth.user_id,
        title=body.title,
        due_at=body.due_at,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


@router.get("/deals/{deal_id}/follow-ups", response_model=list[FollowUpTaskRead])
async def list_follow_ups(deal_id: UUID, db: Db, auth: Auth):
    await _deal_customer(db, deal_id, auth.organization_id)
    return (
        await db.scalars(
            select(FollowUpTask)
            .where(
                FollowUpTask.deal_id == deal_id,
                FollowUpTask.organization_id == auth.organization_id,
            )
            .order_by(FollowUpTask.due_at.asc())
        )
    ).all()


@router.patch("/follow-ups/{task_id}", response_model=FollowUpTaskRead)
async def update_follow_up(task_id: UUID, body: FollowUpTaskPatch, db: Db, auth: Auth):
    row = await db.scalar(
        select(FollowUpTask).where(
            FollowUpTask.id == task_id,
            FollowUpTask.organization_id == auth.organization_id,
        )
    )
    if row is None:
        raise HTTPException(404, "Follow-up task not found")
    row.status = body.status
    await db.commit()
    await db.refresh(row)
    return row

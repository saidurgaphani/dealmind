import logging
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import AuthContext, get_current_auth
from app.core.config import get_settings
from app.db.models import Customer, Deal, IntegrationJob
from app.db.session import get_db_session
from app.schemas.memory import (
    DealMemoriesRead,
    MemoryOperationRead,
    MemoryQuery,
    MemoryRetainRequest,
    RecallRead,
    ReflectRead,
)
from app.services.memory import (
    MemoryUnavailable,
    _fail_job,
    complete_query_job,
    memory_center,
    recall_for_deal,
    reflect_for_deal,
    retain_approved_insights,
    start_query_job,
)

router = APIRouter()
Db = Annotated[AsyncSession, Depends(get_db_session)]
Auth = Annotated[AuthContext, Depends(get_current_auth)]
logger = logging.getLogger("dealmind.memory_api")


async def _deal_and_customer(db: AsyncSession, deal_id: UUID, organization_id: UUID):
    row = await db.execute(
        select(Deal, Customer.name)
        .join(Customer, Customer.id == Deal.customer_id)
        .where(Deal.id == deal_id, Deal.organization_id == organization_id)
    )
    result = row.first()
    if result is None:
        raise HTTPException(404, "Deal not found")
    return result[0], result[1]


@router.get("/deals/{deal_id}/memories", response_model=DealMemoriesRead)
async def get_deal_memories(deal_id: UUID, db: Db, auth: Auth):
    deal, _customer_name = await _deal_and_customer(db, deal_id, auth.organization_id)
    return await memory_center(db, deal, get_settings())


@router.post("/deals/{deal_id}/memories/retain")
async def retain_deal_memories(
    deal_id: UUID, db: Db, auth: Auth, body: MemoryRetainRequest | None = None
):
    deal, customer_name = await _deal_and_customer(db, deal_id, auth.organization_id)
    try:
        result = await retain_approved_insights(
            db,
            deal=deal,
            customer_name=customer_name,
            settings=get_settings(),
            insight_ids=body.insight_ids if body else None,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except MemoryUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    return result


@router.post("/deals/{deal_id}/memories/recall", response_model=RecallRead)
async def recall_deal_memories(deal_id: UUID, body: MemoryQuery, db: Db, auth: Auth):
    deal, _customer_name = await _deal_and_customer(db, deal_id, auth.organization_id)
    if not deal.hindsight_bank_id:
        return {"memories": [], "available": True, "empty": True}
    job = await start_query_job(db, deal, "recall")
    try:
        memories = await recall_for_deal(get_settings(), deal.hindsight_bank_id, body.query)
        await complete_query_job(db, job, result_count=len(memories))
        return {"memories": memories, "available": True, "empty": not memories}
    except Exception as exc:  # noqa: BLE001 - SDK/provider errors have varied exception types.
        logger.warning(
            "memory.recall_unavailable",
            extra={"deal_id": str(deal.id), "error_type": type(exc).__name__},
        )
        await _fail_job(db, job, exc)
        return {
            "memories": [],
            "available": False,
            "empty": False,
            "message": "Hindsight memory is temporarily unavailable",
        }


@router.post("/deals/{deal_id}/memories/reflect", response_model=ReflectRead)
async def reflect_deal_memories(deal_id: UUID, body: MemoryQuery, db: Db, auth: Auth):
    deal, _customer_name = await _deal_and_customer(db, deal_id, auth.organization_id)
    if not deal.hindsight_bank_id:
        return {"answer": "", "based_on": [], "available": True, "empty": True}
    job = await start_query_job(db, deal, "reflect")
    try:
        result = await reflect_for_deal(
            get_settings(), deal.hindsight_bank_id, body.query, deal.name
        )
        await complete_query_job(db, job, result_count=len(result["based_on"]))
        return {**result, "available": True}
    except Exception as exc:  # noqa: BLE001 - SDK/provider errors have varied exception types.
        logger.warning(
            "memory.reflect_unavailable",
            extra={"deal_id": str(deal.id), "error_type": type(exc).__name__},
        )
        await _fail_job(db, job, exc)
        return {
            "answer": "",
            "based_on": [],
            "available": False,
            "empty": False,
            "message": "Hindsight memory is temporarily unavailable",
        }


@router.get("/memory/activity", response_model=list[MemoryOperationRead])
async def get_memory_activity(db: Db, auth: Auth):
    return (
        await db.scalars(
            select(IntegrationJob)
            .where(
                IntegrationJob.organization_id == auth.organization_id,
                IntegrationJob.job_type.like("hindsight_%"),
            )
            .order_by(IntegrationJob.created_at.desc())
            .limit(200)
        )
    ).all()

"""PostgreSQL-backed, deal-isolated Hindsight workflows."""

import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.models import Deal, DealOutcome, ExtractedInsight, IntegrationJob, Interaction
from app.integrations.hindsight.banks import bank_id_for_deal, provision_bank
from app.integrations.hindsight.client import HindsightNotConfigured, hindsight_client
from app.integrations.hindsight.recall import recall_memories
from app.integrations.hindsight.reflect import reflect_memories
from app.integrations.hindsight.retain import retain_insight

logger = logging.getLogger("dealmind.memory")
MAX_ATTEMPTS = 3


class MemoryUnavailable(RuntimeError):
    pass


async def start_query_job(db: AsyncSession, deal: Deal, job_type: str) -> IntegrationJob:
    job = IntegrationJob(
        organization_id=deal.organization_id,
        deal_id=deal.id,
        job_type=f"hindsight_{job_type}",
        status="running",
        dedupe_key=f"memory:{job_type}:{uuid4()}",
        attempt=1,
        metadata_json={},
        started_at=datetime.now(UTC),
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return job


async def complete_query_job(
    db: AsyncSession, job: IntegrationJob, *, result_count: int | None = None
) -> None:
    job.status = "completed"
    job.metadata_json = {"result_count": result_count} if result_count is not None else {}
    job.finished_at = datetime.now(UTC)
    await db.commit()


def _public_error(exc: Exception) -> tuple[str, str]:
    if isinstance(exc, HindsightNotConfigured):
        return "hindsight_not_configured", "Hindsight Cloud is not configured"
    return "hindsight_provider_error", "Hindsight Cloud operation failed"


async def _start_job(
    db: AsyncSession,
    *,
    organization_id: UUID,
    deal_id: UUID,
    job_type: str,
    dedupe_key: str,
    interaction_id: UUID | None = None,
    insight_id: UUID | None = None,
) -> IntegrationJob | None:
    job = await db.scalar(select(IntegrationJob).where(IntegrationJob.dedupe_key == dedupe_key))
    if job and job.status == "completed":
        return None
    if job and job.attempt >= MAX_ATTEMPTS:
        return None
    now = datetime.now(UTC)
    if job is None:
        job = IntegrationJob(
            organization_id=organization_id,
            deal_id=deal_id,
            interaction_id=interaction_id,
            job_type=job_type,
            status="running",
            dedupe_key=dedupe_key,
            attempt=1,
            metadata_json={"insight_id": str(insight_id)} if insight_id else {},
            started_at=now,
        )
        db.add(job)
    else:
        job.status = "running"
        job.attempt += 1
        job.error_code = None
        job.error_message = None
        job.started_at = now
        job.finished_at = None
    await db.commit()
    await db.refresh(job)
    return job


async def _fail_job(db: AsyncSession, job: IntegrationJob, exc: Exception) -> None:
    code, message = _public_error(exc)
    job.status = "failed"
    job.error_code = code
    job.error_message = message
    job.finished_at = datetime.now(UTC)
    logger.warning(
        "memory.provider_operation_failed",
        extra={"operation": job.job_type, "error_type": type(exc).__name__},
    )
    await db.commit()


async def enable_deal_memory(
    db: AsyncSession, deal: Deal, customer_name: str, settings: Settings
) -> str:
    if deal.hindsight_bank_id:
        return deal.hindsight_bank_id
    bank_id = bank_id_for_deal(deal.id)
    dedupe_key = f"memory:deal:{deal.id}:provision"
    job = await _start_job(
        db,
        organization_id=deal.organization_id,
        deal_id=deal.id,
        job_type="hindsight_bank_provision",
        dedupe_key=dedupe_key,
    )
    if job is None:
        if deal.hindsight_bank_id:
            return deal.hindsight_bank_id
        raise MemoryUnavailable("Memory bank provisioning has reached its retry limit")
    try:
        async with hindsight_client(settings) as client:
            response = await provision_bank(
                client, bank_id=bank_id, name=f"{customer_name} — {deal.name}"
            )
        job.status = "completed"
        job.metadata_json = {
            "bank_id": response.bank_id,
            "bank_name": response.name,
            "bank_provisioned": True,
        }
        job.finished_at = datetime.now(UTC)
        deal.hindsight_bank_id = bank_id
        await db.commit()
        return bank_id
    except Exception as exc:
        await _fail_job(db, job, exc)
        raise MemoryUnavailable(_public_error(exc)[1]) from exc


async def delete_deal_memory(settings: Settings, bank_id: str) -> None:
    """Delete a bank before its transactional deal record is removed; tolerate retries."""
    if not settings.hindsight_api_key or not settings.hindsight_base_url:
        raise MemoryUnavailable("Hindsight credentials are required to delete this deal's memory")
    try:
        async with hindsight_client(settings) as client:
            await client.adelete_bank(bank_id=bank_id)
    except Exception as exc:
        status = getattr(exc, "status", None) or getattr(
            getattr(exc, "response", None), "status_code", None
        )
        if status == 404:
            return
        logger.warning(
            "memory.bank_delete_failed",
            extra={"bank_id": bank_id, "error_type": type(exc).__name__},
        )
        raise MemoryUnavailable(
            "Hindsight memory could not be deleted; deal data was preserved"
        ) from exc


async def retain_approved_insights(
    db: AsyncSession,
    *,
    deal: Deal,
    customer_name: str,
    settings: Settings,
    insight_ids: list[UUID] | None = None,
) -> dict[str, int]:
    bank_id = await enable_deal_memory(db, deal, customer_name, settings)
    filters: list[Any] = [
        ExtractedInsight.organization_id == deal.organization_id,
        ExtractedInsight.review_status == "approved",
        Interaction.organization_id == deal.organization_id,
        Interaction.deal_id == deal.id,
    ]
    if insight_ids is not None:
        filters.append(ExtractedInsight.id.in_(insight_ids))
    rows = (
        await db.execute(
            select(ExtractedInsight, Interaction)
            .join(Interaction, Interaction.id == ExtractedInsight.interaction_id)
            .where(*filters)
            .order_by(Interaction.occurred_at, ExtractedInsight.created_at)
        )
    ).all()
    if insight_ids and len(rows) != len(set(insight_ids)):
        raise ValueError("One or more selected insights are not approved for this deal")
    summary = {"retained": 0, "failed": 0, "skipped": 0}
    for insight, interaction in rows:
        dedupe_key = f"memory:insight:{insight.id}"
        job = await _start_job(
            db,
            organization_id=deal.organization_id,
            deal_id=deal.id,
            interaction_id=interaction.id,
            job_type="hindsight_retain",
            dedupe_key=dedupe_key,
            insight_id=insight.id,
        )
        if job is None:
            summary["skipped"] += 1
            continue
        try:
            async with hindsight_client(settings) as client:
                response = await retain_insight(
                    client,
                    bank_id=bank_id,
                    insight_id=insight.id,
                    content=insight.content,
                    category=insight.insight_type,
                    customer_name=customer_name,
                    deal_name=deal.name,
                    interaction_id=interaction.id,
                    interaction_title=interaction.title,
                    occurred_at=interaction.occurred_at,
                    classification=insight.classification,
                    evidence_excerpt=insight.evidence_excerpt,
                )
            if not response.success:
                raise RuntimeError("Hindsight did not confirm the Retain operation")
            job.status = "completed"
            job.metadata_json = {
                "insight_id": str(insight.id),
                "items_count": response.items_count,
                "operation_id": response.operation_id,
                "usage": response.usage.model_dump(mode="json") if response.usage else None,
            }
            job.finished_at = datetime.now(UTC)
            await db.commit()
            summary["retained"] += 1
        except Exception as exc:  # noqa: BLE001 - SDK/provider errors have varied exception types.
            await _fail_job(db, job, exc)
            summary["failed"] += 1
    return summary


async def retain_deal_outcome(
    db: AsyncSession,
    *,
    deal: Deal,
    customer_name: str,
    outcome: DealOutcome,
    settings: Settings,
) -> str:
    """Retain an outcome only in its source deal's stable bank, with bounded idempotent retries."""
    approved_context = (
        await db.execute(
            select(ExtractedInsight, Interaction)
            .join(Interaction, Interaction.id == ExtractedInsight.interaction_id)
            .where(
                ExtractedInsight.organization_id == deal.organization_id,
                ExtractedInsight.review_status == "approved",
                Interaction.organization_id == deal.organization_id,
                Interaction.deal_id == deal.id,
            )
            .order_by(Interaction.occurred_at.desc(), ExtractedInsight.created_at.desc())
            .limit(20)
        )
    ).all()
    outcome_content = outcome.summary
    if approved_context:
        facts = [
            f"{interaction.occurred_at.date().isoformat()} {insight.insight_type}: {insight.content[:500]}"
            for insight, interaction in approved_context
        ]
        outcome_content += " Approved context from this deal (human-reviewed): " + " | ".join(facts)
    bank_id = await enable_deal_memory(db, deal, customer_name, settings)
    dedupe_key = f"memory:outcome:{outcome.id}"
    job = await _start_job(
        db,
        organization_id=deal.organization_id,
        deal_id=deal.id,
        job_type="hindsight_outcome_retain",
        dedupe_key=dedupe_key,
    )
    if job is None:
        existing = await db.scalar(
            select(IntegrationJob).where(IntegrationJob.dedupe_key == dedupe_key)
        )
        if existing and existing.status == "completed":
            return "retained"
        return "retry_limit_reached"
    try:
        async with hindsight_client(settings) as client:
            response = await client.aretain(
                bank_id=bank_id,
                content=outcome_content,
                context=(
                    f"Deal outcome for {customer_name}, deal {deal.name}. "
                    f"Outcome category: {outcome.outcome}. PostgreSQL outcome ID: {outcome.id}."
                ),
                timestamp=outcome.recorded_at,
                document_id=f"dealmind-outcome-{outcome.id.hex}",
                update_mode="replace",
                metadata={
                    "source": "dealmind_deal_outcome",
                    "outcome_id": str(outcome.id),
                    "deal_id": str(deal.id),
                    "organization_id": str(deal.organization_id),
                    "outcome": outcome.outcome,
                },
                tags=["dealmind", "deal_outcome", outcome.outcome],
            )
        if not response.success:
            raise RuntimeError("Hindsight did not confirm the outcome Retain operation")
        job.status = "completed"
        job.metadata_json = {
            "outcome_id": str(outcome.id),
            "items_count": response.items_count,
            "operation_id": response.operation_id,
            "bank_id": bank_id,
        }
        job.finished_at = datetime.now(UTC)
        await db.commit()
        return "retained"
    except Exception as exc:  # noqa: BLE001 - SDK provider exceptions vary by transport.
        await _fail_job(db, job, exc)
        return "failed"


async def _get_memories(client, bank_id: str) -> list[dict[str, Any]]:
    result = await client.alist_memories(bank_id=bank_id, limit=100, offset=0)
    memories = []
    for item in result.items:
        metadata = item.metadata or {}
        source_id = metadata.get("interaction_id")
        try:
            source_interaction_id = UUID(str(source_id)) if source_id else None
        except ValueError:
            source_interaction_id = None
        memories.append(
            {
                "id": item.id,
                "text": item.text or "",
                "type": item.type,
                "context": item.context,
                "entities": item.entities or [],
                "mentioned_at": item.mentioned_at,
                "source_interaction_id": source_interaction_id,
                "category": metadata.get("category"),
                "time_kind": "historical",
            }
        )
    return memories


def recall_result(result) -> list[dict[str, Any]]:
    memories = []
    for item in result.results:
        metadata = item.metadata or {}
        try:
            source_id = UUID(metadata["interaction_id"]) if metadata.get("interaction_id") else None
        except ValueError:
            source_id = None
        memories.append(
            {
                "id": item.id,
                "text": item.text,
                "type": item.type,
                "context": item.context,
                "entities": item.entities or [],
                "mentioned_at": item.mentioned_at,
                "source_interaction_id": source_id,
                "category": metadata.get("category"),
                "time_kind": "historical",
            }
        )
    return memories


async def recall_for_deal(settings: Settings, bank_id: str, query: str):
    async with hindsight_client(settings) as client:
        direct = await recall_memories(client, bank_id=bank_id, query=query)
    return recall_result(direct)


async def reflect_for_deal(settings: Settings, bank_id: str, query: str, deal_name: str):
    async with hindsight_client(settings) as client:
        result = await reflect_memories(
            client,
            bank_id=bank_id,
            query=query,
            context=f"Deal context: {deal_name}. Treat recalled facts as historical unless directly stated otherwise.",
        )
    based_on = []
    if result.based_on:
        based_on = [f"{item.id}: {item.text}" for item in (result.based_on.memories or [])]
        based_on.extend(f"{item.id}: {item.text}" for item in (result.based_on.mental_models or []))
    return {
        "answer": result.text,
        "based_on": based_on,
        "empty": result.abstained or not result.text,
    }


async def deal_activity(db: AsyncSession, deal: Deal):
    return (
        await db.scalars(
            select(IntegrationJob)
            .where(
                IntegrationJob.organization_id == deal.organization_id,
                IntegrationJob.deal_id == deal.id,
                IntegrationJob.job_type.like("hindsight_%"),
            )
            .order_by(IntegrationJob.created_at.desc())
            .limit(100)
        )
    ).all()


async def memory_center(db: AsyncSession, deal: Deal, settings: Settings):
    activity = await deal_activity(db, deal)
    if not deal.hindsight_bank_id:
        return {
            "memories": [],
            "activity": activity,
            "available": True,
            "enabled": False,
            "empty": True,
        }
    try:
        async with hindsight_client(settings) as client:
            memories = await _get_memories(client, deal.hindsight_bank_id)
        return {
            "memories": memories,
            "activity": activity,
            "available": True,
            "enabled": True,
            "empty": not memories,
        }
    except Exception as exc:  # noqa: BLE001 - SDK/provider errors have varied exception types.
        logger.warning(
            "memory.list_unavailable",
            extra={"deal_id": str(deal.id), "error_type": type(exc).__name__},
        )
        code, message = _public_error(exc)
        return {
            "memories": [],
            "activity": activity,
            "available": False,
            "enabled": True,
            "empty": False,
            "message": message
            if code == "hindsight_not_configured"
            else "Hindsight memory is temporarily unavailable",
        }

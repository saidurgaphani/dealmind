import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile as StarletteUploadFile

from app.core.auth import AuthContext, get_current_auth
from app.core.config import get_settings
from app.db.models import Deal, ExtractedInsight, IntegrationJob, Interaction
from app.db.session import get_db_session
from app.schemas.interactions import (
    ExtractionResult,
    InsightPatch,
    InsightRead,
    InteractionCreate,
    InteractionListRead,
    InteractionRead,
    InteractionUpload,
)
from app.services.conversation import (
    EXTRACTION_VERSION,
    ExtractionError,
    GroqConfigurationError,
    analyze_conversation,
    extract_transcript,
    validate_evidence,
)

logger = logging.getLogger("dealmind.interactions")
router = APIRouter()
Db = Annotated[AsyncSession, Depends(get_db_session)]
Auth = Annotated[AuthContext, Depends(get_current_auth)]


async def _get_deal(db: AsyncSession, deal_id: UUID, organization_id: UUID) -> Deal:
    row = await db.scalar(
        select(Deal).where(Deal.id == deal_id, Deal.organization_id == organization_id)
    )
    if row is None:
        raise HTTPException(404, "Deal not found")
    return row


def _cleanup_private_file(file_key: str | None) -> None:
    if file_key:
        target = get_settings().private_upload_dir.resolve() / Path(file_key).name
        target.unlink(missing_ok=True)


async def _save_manual_interaction(
    deal_id: UUID, body: InteractionCreate, db: AsyncSession, auth: AuthContext
):
    await _get_deal(db, deal_id, auth.organization_id)
    row = Interaction(
        organization_id=auth.organization_id,
        deal_id=deal_id,
        source="manual",
        title=body.title,
        occurred_at=body.occurred_at,
        raw_text=body.raw_text,
        extracted_text=body.raw_text,
        created_by=auth.user_id,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


async def _save_uploaded_interaction(
    deal_id: UUID,
    title: str,
    occurred_at: datetime,
    file: UploadFile,
    db: AsyncSession,
    auth: AuthContext,
):
    await _get_deal(db, deal_id, auth.organization_id)
    extracted_text, file_key, _extension = await extract_transcript(file, get_settings())
    row = Interaction(
        organization_id=auth.organization_id,
        deal_id=deal_id,
        source="upload",
        title=title.strip(),
        occurred_at=occurred_at,
        raw_text=extracted_text,
        extracted_text=extracted_text,
        file_key=file_key,
        created_by=auth.user_id,
    )
    try:
        db.add(row)
        await db.commit()
        await db.refresh(row)
        return row
    except Exception:
        await db.rollback()
        _cleanup_private_file(file_key)
        raise


@router.post("/deals/{deal_id}/interactions", response_model=InteractionRead, status_code=201)
async def create_interaction(deal_id: UUID, request: Request, db: Db, auth: Auth):
    content_type = request.headers.get("content-type", "").lower()
    if content_type.startswith("multipart/form-data"):
        async with request.form() as form:
            file = form.get("file")
            if not isinstance(file, StarletteUploadFile):
                raise HTTPException(422, "A transcript file is required for multipart requests")
            try:
                metadata = InteractionUpload.model_validate(
                    {"title": form.get("title"), "occurred_at": form.get("occurred_at")}
                )
            except ValidationError as exc:
                raise RequestValidationError(exc.errors()) from exc
            return await _save_uploaded_interaction(
                deal_id, metadata.title, metadata.occurred_at, file, db, auth
            )
    if not content_type.startswith("application/json"):
        raise HTTPException(415, "Use JSON for notes or multipart form data for transcript uploads")
    try:
        body = InteractionCreate.model_validate(await request.json())
    except ValidationError as exc:
        raise RequestValidationError(exc.errors()) from exc
    except ValueError as exc:
        raise HTTPException(422, "Request body must contain valid JSON") from exc
    return await _save_manual_interaction(deal_id, body, db, auth)


@router.post(
    "/deals/{deal_id}/interactions/upload", response_model=InteractionRead, status_code=201
)
async def upload_interaction(
    deal_id: UUID,
    db: Db,
    auth: Auth,
    title: Annotated[str, Form(min_length=1, max_length=250)],
    occurred_at: Annotated[datetime, Form()],
    file: Annotated[UploadFile, File()],
):
    return await _save_uploaded_interaction(deal_id, title, occurred_at, file, db, auth)


@router.get("/deals/{deal_id}/interactions", response_model=list[InteractionListRead])
async def list_interactions(deal_id: UUID, db: Db, auth: Auth):
    await _get_deal(db, deal_id, auth.organization_id)
    return (
        await db.scalars(
            select(Interaction)
            .where(
                Interaction.deal_id == deal_id,
                Interaction.organization_id == auth.organization_id,
            )
            .order_by(Interaction.occurred_at.desc(), Interaction.created_at.desc())
        )
    ).all()


@router.get("/interactions/{interaction_id}", response_model=InteractionRead)
async def get_interaction(interaction_id: UUID, db: Db, auth: Auth):
    row = await db.scalar(
        select(Interaction).where(
            Interaction.id == interaction_id,
            Interaction.organization_id == auth.organization_id,
        )
    )
    if row is None:
        raise HTTPException(404, "Interaction not found")
    return row


@router.post("/interactions/{interaction_id}/process", response_model=InteractionRead)
async def process_interaction(interaction_id: UUID, db: Db, auth: Auth):
    now = datetime.now(UTC)
    stale_before = now - timedelta(minutes=15)
    stmt = (
        update(Interaction)
        .where(
            Interaction.id == interaction_id,
            Interaction.organization_id == auth.organization_id,
            (
                Interaction.processing_status.in_(["queued", "failed"])
                | (
                    (Interaction.processing_status == "processing")
                    & (Interaction.updated_at < stale_before)
                )
            ),
        )
        .values(
            processing_status="processing",
            processing_error=None,
            attempt_count=Interaction.attempt_count + 1,
            updated_at=now,
        )
        .returning(Interaction)
    )
    row = (await db.execute(stmt)).scalar_one_or_none()
    if row is None:
        existing = await db.scalar(
            select(Interaction).where(
                Interaction.id == interaction_id,
                Interaction.organization_id == auth.organization_id,
            )
        )
        if existing is None:
            raise HTTPException(404, "Interaction not found")
        if existing.processing_status == "completed":
            return existing
        raise HTTPException(409, "This interaction is already being processed")
    await db.execute(
        update(IntegrationJob)
        .where(
            IntegrationJob.interaction_id == row.id,
            IntegrationJob.status == "running",
        )
        .values(
            status="failed",
            error_code="processing_timeout",
            error_message="Previous processing attempt was abandoned",
            finished_at=now,
        )
    )
    job = IntegrationJob(
        organization_id=auth.organization_id,
        interaction_id=row.id,
        job_type="conversation_extraction",
        status="running",
        dedupe_key=f"conversation:{row.id}:attempt:{row.attempt_count}",
        attempt=row.attempt_count,
        model_name=get_settings().groq_model,
    )
    db.add(job)
    await db.commit()
    try:
        extraction, model = await analyze_conversation(row.extracted_text, get_settings())
        validate_evidence(extraction, row.extracted_text)
        result = ExtractionResult.model_validate(extraction)
        row.summary = result.summary
        row.model_name = model
        row.extraction_version = EXTRACTION_VERSION
        row.processed_at = datetime.now(UTC)
        row.processing_status = "completed"
        row.processing_error = None
        for insight in result.insights:
            db.add(
                ExtractedInsight(
                    organization_id=auth.organization_id,
                    interaction_id=row.id,
                    insight_type=insight.type,
                    content=insight.content,
                    evidence_excerpt=insight.evidence_excerpt,
                    confidence=insight.confidence,
                    classification=insight.classification,
                )
            )
        job.status = "completed"
        job.model_name = model
        job.finished_at = datetime.now(UTC)
        job.metadata_json = {"insight_count": len(result.insights), "version": EXTRACTION_VERSION}
    except GroqConfigurationError as exc:
        row.processing_status = "failed"
        row.processing_error = str(exc)
        job.status = "failed"
        job.finished_at = datetime.now(UTC)
        job.error_code = "groq_not_configured"
        job.error_message = str(exc)
        await db.commit()
        raise HTTPException(
            503, "Conversation extraction is unavailable: configure GROQ_API_KEY"
        ) from exc
    except (ExtractionError, Exception) as exc:
        logger.warning(
            "interaction.extraction_failed",
            extra={"interaction_id": str(row.id), "error_type": type(exc).__name__},
        )
        row.processing_status = "failed"
        row.processing_error = "Groq extraction failed or returned invalid structured data"
        job.status = "failed"
        job.finished_at = datetime.now(UTC)
        job.error_code = "extraction_failed"
        job.error_message = row.processing_error
        await db.commit()
        raise HTTPException(502, row.processing_error) from exc
    await db.commit()
    await db.refresh(row)
    return row


@router.get("/interactions/{interaction_id}/insights", response_model=list[InsightRead])
async def list_insights(interaction_id: UUID, db: Db, auth: Auth):
    interaction = await db.scalar(
        select(Interaction.id).where(
            Interaction.id == interaction_id,
            Interaction.organization_id == auth.organization_id,
        )
    )
    if interaction is None:
        raise HTTPException(404, "Interaction not found")
    return (
        await db.scalars(
            select(ExtractedInsight)
            .where(
                ExtractedInsight.interaction_id == interaction_id,
                ExtractedInsight.organization_id == auth.organization_id,
            )
            .order_by(ExtractedInsight.created_at)
        )
    ).all()


async def _get_pending_insight(db: AsyncSession, insight_id: UUID, organization_id: UUID):
    insight = await db.scalar(
        select(ExtractedInsight).where(
            ExtractedInsight.id == insight_id,
            ExtractedInsight.organization_id == organization_id,
        )
    )
    if insight is None:
        raise HTTPException(404, "Insight not found")
    if insight.review_status != "pending":
        raise HTTPException(409, "Only pending insights can be reviewed")
    return insight


@router.patch("/insights/{insight_id}", response_model=InsightRead)
async def patch_insight(insight_id: UUID, body: InsightPatch, db: Db, auth: Auth):
    insight = await _get_pending_insight(db, insight_id, auth.organization_id)
    interaction = await db.get(Interaction, insight.interaction_id)
    changes = body.model_dump(exclude_unset=True)
    if "type" in changes:
        changes["insight_type"] = changes.pop("type")
    evidence = changes.get("evidence_excerpt", insight.evidence_excerpt)
    if "evidence_excerpt" in changes:
        from app.schemas.interactions import InsightDraft

        draft = InsightDraft(
            type=insight.insight_type,
            content=changes.get("content", insight.content),
            evidence_excerpt=evidence,
            confidence=changes.get("confidence", insight.confidence),
            classification=changes.get("classification", insight.classification),
        )
        from app.schemas.interactions import ExtractionResult

        try:
            validate_evidence(
                ExtractionResult(summary="", insights=[draft]), interaction.extracted_text
            )
        except ExtractionError as exc:
            raise HTTPException(422, str(exc)) from exc
    updated = (
        await db.execute(
            update(ExtractedInsight)
            .where(
                ExtractedInsight.id == insight_id,
                ExtractedInsight.organization_id == auth.organization_id,
                ExtractedInsight.review_status == "pending",
            )
            .values(**changes)
            .returning(ExtractedInsight)
        )
    ).scalar_one_or_none()
    if updated is None:
        raise HTTPException(409, "Only pending insights can be edited")
    await db.commit()
    await db.refresh(updated)
    return updated


async def _review(insight_id: UUID, db: AsyncSession, auth: Auth, status: str):
    now = datetime.now(UTC)
    insight = (
        await db.execute(
            update(ExtractedInsight)
            .where(
                ExtractedInsight.id == insight_id,
                ExtractedInsight.organization_id == auth.organization_id,
                ExtractedInsight.review_status == "pending",
            )
            .values(review_status=status, reviewed_by=auth.user_id, reviewed_at=now)
            .returning(ExtractedInsight)
        )
    ).scalar_one_or_none()
    if insight is None:
        exists = await db.scalar(
            select(ExtractedInsight.id).where(
                ExtractedInsight.id == insight_id,
                ExtractedInsight.organization_id == auth.organization_id,
            )
        )
        if exists is None:
            raise HTTPException(404, "Insight not found")
        raise HTTPException(409, "Only pending insights can be reviewed")
    await db.commit()
    await db.refresh(insight)
    return insight


@router.post("/insights/{insight_id}/approve", response_model=InsightRead)
async def approve_insight(insight_id: UUID, db: Db, auth: Auth):
    insight = await _review(insight_id, db, auth, "approved")
    from sqlalchemy import select

    from app.db.models import Customer, Deal
    from app.services.memory import MemoryUnavailable, retain_approved_insights

    row = await db.execute(
        select(Deal, Customer.name)
        .join(Customer, Customer.id == Deal.customer_id)
        .join(Interaction, Interaction.deal_id == Deal.id)
        .where(
            Interaction.id == insight.interaction_id,
            Deal.organization_id == auth.organization_id,
        )
    )
    deal_customer = row.first()
    if deal_customer:
        try:
            await retain_approved_insights(
                db,
                deal=deal_customer[0],
                customer_name=deal_customer[1],
                settings=get_settings(),
                insight_ids=[insight.id],
            )
        except MemoryUnavailable:
            # Approval is durable in PostgreSQL; Memory Center exposes the failed job for retry.
            pass
    return insight


@router.post("/insights/{insight_id}/reject", response_model=InsightRead)
async def reject_insight(insight_id: UUID, db: Db, auth: Auth):
    return await _review(insight_id, db, auth, "rejected")

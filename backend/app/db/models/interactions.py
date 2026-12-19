from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Interaction(Base):
    __tablename__ = "interactions"
    __table_args__ = (
        UniqueConstraint("id", "organization_id", name="uq_interaction_id_org"),
        ForeignKeyConstraint(
            ["deal_id", "organization_id"],
            ["deals.id", "deals.organization_id"],
            ondelete="CASCADE",
            name="fk_interaction_deal_org",
        ),
        CheckConstraint("source in ('manual', 'upload')", name="ck_interaction_source"),
        CheckConstraint(
            "processing_status in ('queued', 'processing', 'completed', 'failed')",
            name="ck_interaction_processing_status",
        ),
        Index("ix_interactions_org_deal_occurred", "organization_id", "deal_id", "occurred_at"),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    organization_id: Mapped[UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    deal_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False)
    title: Mapped[str] = mapped_column(String(250), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    raw_text: Mapped[str | None] = mapped_column(Text)
    extracted_text: Mapped[str] = mapped_column(Text, nullable=False)
    summary: Mapped[str | None] = mapped_column(Text)
    processing_status: Mapped[str] = mapped_column(String(20), nullable=False, default="queued")
    processing_error: Mapped[str | None] = mapped_column(Text)
    file_key: Mapped[str | None] = mapped_column(String(80))
    created_by: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    model_name: Mapped[str | None] = mapped_column(String(120))
    extraction_version: Mapped[str | None] = mapped_column(String(40))
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    insights: Mapped[list["ExtractedInsight"]] = relationship(
        back_populates="interaction", cascade="all, delete-orphan"
    )


class ExtractedInsight(Base):
    __tablename__ = "extracted_insights"
    __table_args__ = (
        ForeignKeyConstraint(
            ["interaction_id", "organization_id"],
            ["interactions.id", "interactions.organization_id"],
            ondelete="CASCADE",
            name="fk_insight_interaction_org",
        ),
        CheckConstraint("confidence >= 0 AND confidence <= 1", name="ck_insight_confidence"),
        CheckConstraint(
            "classification in ('explicit', 'inferred')", name="ck_insight_classification"
        ),
        CheckConstraint(
            "review_status in ('pending', 'approved', 'rejected')", name="ck_insight_review_status"
        ),
        Index(
            "ix_insights_org_interaction_status",
            "organization_id",
            "interaction_id",
            "review_status",
        ),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    organization_id: Mapped[UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    interaction_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    insight_type: Mapped[str] = mapped_column(String(40), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_excerpt: Mapped[str] = mapped_column(Text, nullable=False)
    confidence: Mapped[float] = mapped_column(nullable=False)
    classification: Mapped[str] = mapped_column(String(20), nullable=False)
    review_status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    reviewed_by: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    interaction: Mapped[Interaction] = relationship(back_populates="insights")


class IntegrationJob(Base):
    __tablename__ = "integration_jobs"
    __table_args__ = (
        ForeignKeyConstraint(
            ["interaction_id", "organization_id"],
            ["interactions.id", "interactions.organization_id"],
            ondelete="CASCADE",
            name="fk_integration_job_interaction_org",
        ),
        ForeignKeyConstraint(
            ["deal_id", "organization_id"],
            ["deals.id", "deals.organization_id"],
            ondelete="CASCADE",
            name="fk_integration_job_deal_org",
        ),
        CheckConstraint("status in ('running', 'completed', 'failed')", name="ck_job_status"),
        Index("ix_integration_jobs_org_created", "organization_id", "created_at"),
        Index(
            "ix_integration_jobs_org_deal_created",
            "organization_id",
            "deal_id",
            "created_at",
        ),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    organization_id: Mapped[UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    interaction_id: Mapped[UUID | None] = mapped_column(Uuid)
    deal_id: Mapped[UUID | None] = mapped_column(Uuid)
    job_type: Mapped[str] = mapped_column(String(60), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="running")
    dedupe_key: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    attempt: Mapped[int] = mapped_column(Integer, nullable=False)
    model_name: Mapped[str | None] = mapped_column(String(120))
    error_code: Mapped[str | None] = mapped_column(String(80))
    error_message: Mapped[str | None] = mapped_column(Text)
    metadata_json: Mapped[dict | None] = mapped_column(JSON)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class DealOutcome(Base):
    __tablename__ = "deal_outcomes"
    __table_args__ = (
        ForeignKeyConstraint(
            ["deal_id", "organization_id"],
            ["deals.id", "deals.organization_id"],
            name="fk_deal_outcome_deal_org",
            ondelete="CASCADE",
        ),
        UniqueConstraint("deal_id", "organization_id", name="uq_deal_outcome_once"),
        CheckConstraint("outcome in ('won', 'lost', 'no_decision')", name="ck_deal_outcome_type"),
        CheckConstraint(
            "final_deal_value is null or final_deal_value >= 0",
            name="ck_deal_outcome_value",
        ),
        Index("ix_deal_outcomes_org_recorded", "organization_id", "recorded_at"),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    organization_id: Mapped[UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    deal_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    outcome: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    customer_feedback: Mapped[str | None] = mapped_column(Text)
    final_deal_value: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    winning_factors: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    lost_reasons: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    competitor_involvement: Mapped[str | None] = mapped_column(Text)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    recorded_by: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class FollowUpTask(Base):
    __tablename__ = "follow_up_tasks"
    __table_args__ = (
        ForeignKeyConstraint(
            ["deal_id", "organization_id"],
            ["deals.id", "deals.organization_id"],
            name="fk_follow_up_task_deal_org",
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "status in ('open', 'completed', 'cancelled')", name="ck_follow_up_task_status"
        ),
        Index("ix_follow_up_tasks_org_due", "organization_id", "status", "due_at"),
        Index("ix_follow_up_tasks_org_deal_due", "organization_id", "deal_id", "due_at"),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    organization_id: Mapped[UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    deal_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    created_by: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

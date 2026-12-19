"""capture outcomes and dashboard follow-up analytics

Revision ID: 97bb2bd9df01
Revises: 36af29a4c9bd
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "97bb2bd9df01"
down_revision: str | None = "36af29a4c9bd"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_deal_status", "deals", type_="check")
    op.create_check_constraint(
        "ck_deal_status", "deals", "status in ('open', 'won', 'lost', 'no_decision')"
    )
    op.create_table(
        "deal_outcomes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("deal_id", sa.Uuid(), nullable=False),
        sa.Column("outcome", sa.String(length=20), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("customer_feedback", sa.Text(), nullable=True),
        sa.Column("final_deal_value", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("winning_factors", sa.JSON(), nullable=False),
        sa.Column("lost_reasons", sa.JSON(), nullable=False),
        sa.Column("competitor_involvement", sa.Text(), nullable=True),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("recorded_by", sa.Uuid(), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("outcome in ('won', 'lost', 'no_decision')", name="ck_deal_outcome_type"),
        sa.CheckConstraint("final_deal_value is null or final_deal_value >= 0", name="ck_deal_outcome_value"),
        sa.ForeignKeyConstraint(["deal_id", "organization_id"], ["deals.id", "deals.organization_id"], name="fk_deal_outcome_deal_org", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recorded_by"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("deal_id", "organization_id", name="uq_deal_outcome_once"),
    )
    op.create_index("ix_deal_outcomes_org_recorded", "deal_outcomes", ["organization_id", "recorded_at"])
    op.create_table(
        "follow_up_tasks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("deal_id", sa.Uuid(), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=500), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status in ('open', 'completed', 'cancelled')", name="ck_follow_up_task_status"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["deal_id", "organization_id"], ["deals.id", "deals.organization_id"], name="fk_follow_up_task_deal_org", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_follow_up_tasks_org_due", "follow_up_tasks", ["organization_id", "status", "due_at"])
    op.create_index("ix_follow_up_tasks_org_deal_due", "follow_up_tasks", ["organization_id", "deal_id", "due_at"])


def downgrade() -> None:
    op.drop_index("ix_follow_up_tasks_org_deal_due", table_name="follow_up_tasks")
    op.drop_index("ix_follow_up_tasks_org_due", table_name="follow_up_tasks")
    op.drop_table("follow_up_tasks")
    op.drop_index("ix_deal_outcomes_org_recorded", table_name="deal_outcomes")
    op.drop_table("deal_outcomes")
    op.drop_constraint("ck_deal_status", "deals", type_="check")
    op.create_check_constraint("ck_deal_status", "deals", "status in ('open', 'won', 'lost')")

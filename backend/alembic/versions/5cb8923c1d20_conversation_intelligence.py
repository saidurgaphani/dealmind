"""conversation intelligence

Revision ID: 5cb8923c1d20
Revises: 26aea31e5d8b
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "5cb8923c1d20"
down_revision: str | None = "26aea31e5d8b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_unique_constraint("uq_deal_id_org", "deals", ["id", "organization_id"])
    op.create_table(
        "interactions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("deal_id", sa.Uuid(), nullable=False),
        sa.Column("source", sa.String(20), nullable=False),
        sa.Column("title", sa.String(250), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("raw_text", sa.Text(), nullable=True),
        sa.Column("extracted_text", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("processing_status", sa.String(20), nullable=False),
        sa.Column("processing_error", sa.Text(), nullable=True),
        sa.Column("file_key", sa.String(80), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("model_name", sa.String(120), nullable=True),
        sa.Column("extraction_version", sa.String(40), nullable=True),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("attempt_count", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.UniqueConstraint("id", "organization_id", name="uq_interaction_id_org"),
        sa.CheckConstraint("source in ('manual', 'upload')", name="ck_interaction_source"),
        sa.CheckConstraint(
            "processing_status in ('queued', 'processing', 'completed', 'failed')",
            name="ck_interaction_processing_status",
        ),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(
            ["deal_id", "organization_id"],
            ["deals.id", "deals.organization_id"],
            ondelete="CASCADE",
            name="fk_interaction_deal_org",
        ),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_interactions_org_deal_occurred",
        "interactions",
        ["organization_id", "deal_id", "occurred_at"],
    )
    op.create_table(
        "extracted_insights",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("interaction_id", sa.Uuid(), nullable=False),
        sa.Column("insight_type", sa.String(40), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("evidence_excerpt", sa.Text(), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("classification", sa.String(20), nullable=False),
        sa.Column("review_status", sa.String(20), nullable=False),
        sa.Column("reviewed_by", sa.Uuid(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint("confidence >= 0 AND confidence <= 1", name="ck_insight_confidence"),
        sa.CheckConstraint(
            "classification in ('explicit', 'inferred')", name="ck_insight_classification"
        ),
        sa.CheckConstraint(
            "review_status in ('pending', 'approved', 'rejected')", name="ck_insight_review_status"
        ),
        sa.ForeignKeyConstraint(
            ["interaction_id", "organization_id"],
            ["interactions.id", "interactions.organization_id"],
            ondelete="CASCADE",
            name="fk_insight_interaction_org",
        ),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_insights_org_interaction_status",
        "extracted_insights",
        ["organization_id", "interaction_id", "review_status"],
    )
    op.create_table(
        "integration_jobs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("interaction_id", sa.Uuid(), nullable=False),
        sa.Column("job_type", sa.String(60), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("dedupe_key", sa.String(120), nullable=False),
        sa.Column("attempt", sa.Integer(), nullable=False),
        sa.Column("model_name", sa.String(120), nullable=True),
        sa.Column("error_code", sa.String(80), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint("status in ('running', 'completed', 'failed')", name="ck_job_status"),
        sa.ForeignKeyConstraint(
            ["interaction_id", "organization_id"],
            ["interactions.id", "interactions.organization_id"],
            ondelete="CASCADE",
            name="fk_integration_job_interaction_org",
        ),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("dedupe_key"),
    )
    op.create_index(
        "ix_integration_jobs_org_created", "integration_jobs", ["organization_id", "created_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_integration_jobs_org_created", table_name="integration_jobs")
    op.drop_table("integration_jobs")
    op.drop_index("ix_insights_org_interaction_status", table_name="extracted_insights")
    op.drop_table("extracted_insights")
    op.drop_index("ix_interactions_org_deal_occurred", table_name="interactions")
    op.drop_table("interactions")
    op.drop_constraint("uq_deal_id_org", "deals", type_="unique")

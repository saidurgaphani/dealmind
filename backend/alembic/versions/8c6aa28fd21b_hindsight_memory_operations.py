"""hindsight memory operation tracking

Revision ID: 8c6aa28fd21b
Revises: 5cb8923c1d20
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "8c6aa28fd21b"
down_revision: str | None = "5cb8923c1d20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("integration_jobs", "interaction_id", nullable=True)
    op.add_column("integration_jobs", sa.Column("deal_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_integration_job_deal_org",
        "integration_jobs",
        "deals",
        ["deal_id", "organization_id"],
        ["id", "organization_id"],
        ondelete="CASCADE",
    )
    op.create_index(
        "ix_integration_jobs_org_deal_created",
        "integration_jobs",
        ["organization_id", "deal_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_integration_jobs_org_deal_created", table_name="integration_jobs")
    op.drop_constraint("fk_integration_job_deal_org", "integration_jobs", type_="foreignkey")
    op.drop_column("integration_jobs", "deal_id")
    op.alter_column("integration_jobs", "interaction_id", nullable=False)

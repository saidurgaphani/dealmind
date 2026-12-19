from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import AuthContext, get_current_auth
from app.db.models import Customer, Deal, DealOutcome, FollowUpTask, Interaction
from app.db.session import get_db_session
from app.schemas.crm import DashboardActivity, DashboardMetrics, DashboardPipeline

router = APIRouter()
Db = Annotated[AsyncSession, Depends(get_db_session)]
Auth = Annotated[AuthContext, Depends(get_current_auth)]


@router.get("/dashboard/metrics", response_model=DashboardMetrics)
async def dashboard_metrics(db: Db, auth: Auth):
    org = auth.organization_id
    customer_count = (
        await db.scalar(
            select(func.count()).select_from(Customer).where(Customer.organization_id == org)
        )
        or 0
    )
    active = (
        await db.scalar(
            select(func.count())
            .select_from(Deal)
            .where(Deal.organization_id == org, Deal.status == "open")
        )
        or 0
    )
    pipeline = await db.scalar(
        select(func.coalesce(func.sum(Deal.amount), 0)).where(
            Deal.organization_id == org, Deal.status == "open"
        )
    ) or Decimal(0)
    status_counts = dict(
        (
            await db.execute(
                select(Deal.status, func.count())
                .where(Deal.organization_id == org)
                .group_by(Deal.status)
            )
        ).all()
    )
    won_amount = await db.scalar(
        select(func.coalesce(func.sum(func.coalesce(DealOutcome.final_deal_value, Deal.amount)), 0))
        .select_from(Deal)
        .outerjoin(
            DealOutcome, (DealOutcome.deal_id == Deal.id) & (DealOutcome.organization_id == org)
        )
        .where(Deal.organization_id == org, Deal.status == "won")
    ) or Decimal(0)
    average_value = await db.scalar(
        select(func.avg(func.coalesce(DealOutcome.final_deal_value, Deal.amount)))
        .select_from(Deal)
        .outerjoin(
            DealOutcome, (DealOutcome.deal_id == Deal.id) & (DealOutcome.organization_id == org)
        )
        .where(Deal.organization_id == org, Deal.status.in_(["won", "lost", "no_decision"]))
    ) or Decimal(0)
    stage_counts = dict(
        (
            await db.execute(
                select(Deal.stage, func.count())
                .where(Deal.organization_id == org)
                .group_by(Deal.stage)
            )
        ).all()
    )
    since = datetime.now(UTC) - timedelta(days=30)
    recent_interactions = (
        await db.scalar(
            select(func.count())
            .select_from(Interaction)
            .where(Interaction.organization_id == org, Interaction.occurred_at >= since)
        )
        or 0
    )
    follow_ups_due = (
        await db.scalar(
            select(func.count())
            .select_from(FollowUpTask)
            .where(
                FollowUpTask.organization_id == org,
                FollowUpTask.status == "open",
                FollowUpTask.due_at <= datetime.now(UTC),
            )
        )
        or 0
    )
    won = status_counts.get("won", 0)
    lost = status_counts.get("lost", 0)
    decided = won + lost
    return {
        "customer_count": customer_count,
        "active_deal_count": active,
        "pipeline_amount": pipeline,
        "won_amount": won_amount,
        "deals_by_stage": stage_counts,
        "won_deal_count": status_counts.get("won", 0),
        "lost_deal_count": lost,
        "no_decision_deal_count": status_counts.get("no_decision", 0),
        "conversion_rate": (won / decided) if decided else 0,
        "average_deal_value": average_value,
        "recent_interaction_count": recent_interactions,
        "follow_ups_due": follow_ups_due,
    }


@router.get("/dashboard/pipeline", response_model=DashboardPipeline)
async def dashboard_pipeline(db: Db, auth: Auth):
    rows = (
        await db.execute(
            select(
                Deal.stage,
                func.count().label("count"),
                func.coalesce(func.sum(Deal.amount), 0).label("value"),
            )
            .where(Deal.organization_id == auth.organization_id, Deal.status == "open")
            .group_by(Deal.stage)
            .order_by(Deal.stage)
        )
    ).all()
    total = await db.scalar(
        select(func.coalesce(func.sum(Deal.amount), 0)).where(
            Deal.organization_id == auth.organization_id, Deal.status == "open"
        )
    ) or Decimal(0)
    return {
        "total_pipeline_value": total,
        "active_deal_count": sum(row.count for row in rows),
        "stages": [
            {"stage": row.stage, "deal_count": row.count, "pipeline_value": row.value}
            for row in rows
        ],
    }


@router.get("/dashboard/activity", response_model=DashboardActivity)
async def dashboard_activity(db: Db, auth: Auth):
    org = auth.organization_id
    interactions = (
        await db.execute(
            select(Interaction, Deal.name, Customer.name)
            .join(Deal, (Deal.id == Interaction.deal_id) & (Deal.organization_id == org))
            .join(Customer, (Customer.id == Deal.customer_id) & (Customer.organization_id == org))
            .where(Interaction.organization_id == org)
            .order_by(Interaction.occurred_at.desc())
            .limit(10)
        )
    ).all()
    outcomes = (
        await db.execute(
            select(DealOutcome, Deal.name, Customer.name)
            .join(Deal, (Deal.id == DealOutcome.deal_id) & (Deal.organization_id == org))
            .join(Customer, (Customer.id == Deal.customer_id) & (Customer.organization_id == org))
            .where(DealOutcome.organization_id == org)
            .order_by(DealOutcome.recorded_at.desc())
            .limit(10)
        )
    ).all()
    due = (
        await db.execute(
            select(FollowUpTask, Deal.name, Customer.name)
            .join(Deal, (Deal.id == FollowUpTask.deal_id) & (Deal.organization_id == org))
            .join(Customer, (Customer.id == Deal.customer_id) & (Customer.organization_id == org))
            .where(
                FollowUpTask.organization_id == org,
                FollowUpTask.status == "open",
                FollowUpTask.due_at <= datetime.now(UTC),
            )
            .order_by(FollowUpTask.due_at.asc())
            .limit(20)
        )
    ).all()
    return {
        "recent_interactions": [
            {
                "id": row.id,
                "deal_id": row.deal_id,
                "deal_name": deal_name,
                "customer_name": customer_name,
                "title": row.title,
                "occurred_at": row.occurred_at,
                "summary": row.summary,
            }
            for row, deal_name, customer_name in interactions
        ],
        "recent_outcomes": [
            {
                "id": row.id,
                "deal_id": row.deal_id,
                "deal_name": deal_name,
                "customer_name": customer_name,
                "outcome": row.outcome,
                "summary": row.summary,
                "recorded_at": row.recorded_at,
            }
            for row, deal_name, customer_name in outcomes
        ],
        "follow_ups_due": [
            {
                "id": row.id,
                "deal_id": row.deal_id,
                "deal_name": deal_name,
                "customer_name": customer_name,
                "title": row.title,
                "due_at": row.due_at,
                "status": row.status,
            }
            for row, deal_name, customer_name in due
        ],
    }

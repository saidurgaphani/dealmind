"""Approved-insight Retain operations."""

from datetime import datetime
from uuid import UUID

from hindsight_client import Hindsight


async def retain_insight(
    client: Hindsight,
    *,
    bank_id: str,
    insight_id: UUID,
    content: str,
    category: str,
    customer_name: str,
    deal_name: str,
    interaction_id: UUID,
    interaction_title: str,
    occurred_at: datetime,
    classification: str,
    evidence_excerpt: str,
):
    contextual_content = (
        f"{customer_name} — {deal_name}: {content.strip()} "
        f"(Evidence: {evidence_excerpt}. Source: {interaction_title}; {occurred_at.isoformat()}; "
        f"{classification} insight.)"
    )
    return await client.aretain(
        bank_id=bank_id,
        content=contextual_content,
        context=(
            f"Approved DealMind insight. Category: {category}. Customer: {customer_name}. "
            f"Deal: {deal_name}. Source interaction ID: {interaction_id}."
        ),
        timestamp=occurred_at,
        document_id=f"dealmind-insight-{insight_id.hex}",
        update_mode="replace",
        metadata={
            "source": "dealmind_approved_insight",
            "insight_id": str(insight_id),
            "interaction_id": str(interaction_id),
            "category": category,
            "classification": classification,
        },
        tags=["dealmind", category],
    )

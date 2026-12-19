"""Server-owned, stable Hindsight bank provisioning."""

from uuid import UUID

from hindsight_client import Hindsight


def bank_id_for_deal(deal_id: UUID) -> str:
    return f"dealmind-deal-{deal_id.hex}"


async def provision_bank(client: Hindsight, *, bank_id: str, name: str):
    # SDK create_bank is documented as create-or-update, so this is safe to retry.
    return await client.acreate_bank(
        bank_id=bank_id,
        name=name,
        background=f"Deal-specific sales memory for {name}. Keep only useful, sourced deal history.",
        retain_mission="Extract only facts stated in retained, human-approved deal insights.",
        reflect_mission="Summarize sourced historical deal knowledge; distinguish it from current CRM state.",
    )

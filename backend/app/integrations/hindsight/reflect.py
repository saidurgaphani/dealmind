"""Reflective synthesis over a deal's accumulated Hindsight memories."""

from hindsight_client import Hindsight


async def reflect_memories(client: Hindsight, *, bank_id: str, query: str, context: str):
    return await client.areflect(
        bank_id=bank_id,
        query=query,
        context=context,
        budget="mid",
        include_facts=True,
    )

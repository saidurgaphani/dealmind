"""Deal-specific direct memory retrieval."""

from hindsight_client import Hindsight


async def recall_memories(client: Hindsight, *, bank_id: str, query: str):
    return await client.arecall(
        bank_id=bank_id,
        query=query,
        max_tokens=4096,
        budget="mid",
        include_source_facts=True,
    )

"""Opt-in checks that exercise the real provider APIs and clean up test data."""

import os
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.integrations.hindsight.banks import provision_bank
from app.integrations.hindsight.client import hindsight_client
from app.integrations.hindsight.recall import recall_memories
from app.integrations.hindsight.reflect import reflect_memories
from app.services.conversation import analyze_conversation


@pytest.mark.asyncio
async def test_live_groq_conversation_extraction():
    api_key = os.getenv("GROQ_API_KEY")
    if os.getenv("RUN_PROVIDER_LIVE_TESTS") != "1" or not api_key:
        pytest.skip("Set RUN_PROVIDER_LIVE_TESTS=1 and GROQ_API_KEY to call Groq")
    source = "The customer requires SSO before launch."
    result, model = await analyze_conversation(
        source,
        Settings(groq_api_key=SecretStr(api_key), groq_model=os.getenv("GROQ_MODEL")),
    )
    assert model
    assert result.insights
    assert all(
        insight.evidence_excerpt.casefold() in source.casefold() for insight in result.insights
    )


@pytest.mark.asyncio
async def test_live_hindsight_bank_retain_recall_reflect_and_delete():
    api_key = os.getenv("HINDSIGHT_API_KEY")
    if os.getenv("RUN_PROVIDER_LIVE_TESTS") != "1" or not api_key:
        pytest.skip("Set RUN_PROVIDER_LIVE_TESTS=1 and HINDSIGHT_API_KEY to call Hindsight")
    settings = Settings(
        hindsight_api_key=SecretStr(api_key),
        hindsight_base_url=os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.ai"),
    )
    bank_id = f"dealmind-test-{uuid4().hex}"
    marker = f"Live provider test marker {uuid4().hex}"
    async with hindsight_client(settings) as client:
        created = False
        try:
            await provision_bank(client, bank_id=bank_id, name="DealMind isolated integration test")
            created = True
            retained = await client.aretain(
                bank_id=bank_id,
                content=marker,
                context="Isolated automated integration-test fact.",
                timestamp=datetime.now(UTC),
                document_id=f"dealmind-test-{uuid4().hex}",
                update_mode="replace",
                metadata={"source": "dealmind_live_integration_test"},
                tags=["dealmind", "integration_test"],
            )
            assert retained.success
            recalled = await recall_memories(client, bank_id=bank_id, query=marker)
            assert isinstance(recalled.results, list)
            reflected = await reflect_memories(
                client,
                bank_id=bank_id,
                query=marker,
                context="This is an isolated provider integration test.",
            )
            assert isinstance(reflected.text, str)
        finally:
            if created:
                await client.adelete_bank(bank_id=bank_id)

from contextlib import asynccontextmanager
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest

from app.core.config import Settings, get_settings
from app.schemas.interactions import ExtractionResult
from app.services.memory import MemoryUnavailable, delete_deal_memory
from app.tests.test_interactions import headers


@pytest.mark.asyncio
async def test_deal_bank_deletion_requires_credentials_and_calls_sdk(monkeypatch):
    with pytest.raises(MemoryUnavailable, match="credentials"):
        await delete_deal_memory(Settings(hindsight_api_key=None), "bank-test")

    deleted = []

    class FakeHindsight:
        async def adelete_bank(self, *, bank_id):
            deleted.append(bank_id)

    @asynccontextmanager
    async def fake_client(_settings):
        yield FakeHindsight()

    monkeypatch.setattr("app.services.memory.hindsight_client", fake_client)
    await delete_deal_memory(Settings(hindsight_api_key="test-key"), "bank-test")
    assert deleted == ["bank-test"]


class FakeHindsight:
    def __init__(self):
        self.retained = []
        self.bank_calls = []
        self.fail_retains = 0
        self.fail_recalls = 0
        self.fail_reflections = 0
        self.deleted_banks = []

    async def acreate_bank(self, **kwargs):
        self.bank_calls.append(kwargs)
        return SimpleNamespace(bank_id=kwargs["bank_id"], name=kwargs["name"])

    async def aretain(self, **kwargs):
        if self.fail_retains:
            self.fail_retains -= 1
            raise RuntimeError("simulated provider outage")
        self.retained.append(kwargs)
        return SimpleNamespace(success=True, items_count=1, operation_id=None, usage=None)

    async def alist_memories(self, **kwargs):
        memory = SimpleNamespace(
            id="mem_1",
            text="Customer raised an initial pricing objection.",
            type="experience",
            context="Approved DealMind insight.",
            entities=["Acme Technologies"],
            mentioned_at=datetime.now(UTC).isoformat(),
            metadata={
                "interaction_id": "00000000-0000-0000-0000-000000000001",
                "category": "objection",
            },
        )
        return SimpleNamespace(items=[memory], total=1)

    async def arecall(self, **kwargs):
        if self.fail_recalls:
            self.fail_recalls -= 1
            raise RuntimeError("simulated recall outage")
        memory = SimpleNamespace(
            id="mem_1",
            text="Customer raised an initial pricing objection.",
            type="experience",
            context="Approved DealMind insight.",
            entities=["Acme Technologies"],
            mentioned_at=datetime.now(UTC).isoformat(),
            metadata={"category": "objection", "interaction_id": None},
        )
        return SimpleNamespace(results=[memory])

    async def areflect(self, **kwargs):
        if self.fail_reflections:
            self.fail_reflections -= 1
            raise RuntimeError("simulated reflect outage")
        return SimpleNamespace(
            text="Earlier, the customer objected to pricing.",
            based_on=SimpleNamespace(
                memories=[SimpleNamespace(id="mem_1", text="Customer raised a pricing concern.")],
                mental_models=[],
            ),
            abstained=False,
        )

    async def aclose(self):
        return None

    async def adelete_bank(self, *, bank_id):
        self.deleted_banks.append(bank_id)


@pytest.mark.asyncio
async def test_deal_memory_retain_recall_reflect_and_isolation(crm_env, monkeypatch):
    client, key, _ids = crm_env
    provider = FakeHindsight()
    provider.fail_retains = 1
    provider.fail_recalls = 1
    provider.fail_reflections = 1
    customer = await client.post(
        "/api/v1/customers",
        headers=headers(key),
        json={"name": "Acme Technologies", "industry": "Technology"},
    )
    acme_deal = await client.post(
        "/api/v1/deals",
        headers=headers(key),
        json={
            "customer_id": customer.json()["id"],
            "name": "Enterprise Platform",
            "amount": "0.00",
        },
    )
    deal_id = acme_deal.json()["id"]

    @asynccontextmanager
    async def fake_client(_settings):
        yield provider

    async def extraction(_text, _settings):
        return (
            ExtractionResult.model_validate(
                {
                    "summary": "Pricing, budget approval, implementation support, and stakeholders were discussed.",
                    "insights": [
                        {
                            "type": "objection",
                            "content": "The initial pricing was above expectations.",
                            "evidence_excerpt": "The initial price is above our expectations.",
                            "confidence": 0.96,
                            "classification": "explicit",
                        },
                        {
                            "type": "budget",
                            "content": "The budget requires CFO approval before signature.",
                            "evidence_excerpt": "Our CFO must approve the budget before we sign.",
                            "confidence": 0.94,
                            "classification": "explicit",
                        },
                        {
                            "type": "preference",
                            "content": "The customer prefers guided implementation support.",
                            "evidence_excerpt": "We prefer guided implementation support.",
                            "confidence": 0.92,
                            "classification": "explicit",
                        },
                        {
                            "type": "stakeholder",
                            "content": "The buying team evaluates security, implementation time, and support coverage.",
                            "evidence_excerpt": "The team will decide based on security, rollout time, and support coverage.",
                            "confidence": 0.91,
                            "classification": "explicit",
                        },
                        {
                            "type": "unknown",
                            "content": "A pilot rollout date has not been decided.",
                            "evidence_excerpt": "We have not set a rollout date.",
                            "confidence": 0.94,
                            "classification": "explicit",
                        },
                    ],
                }
            ),
            "test-model",
        )

    monkeypatch.setattr("app.services.memory.hindsight_client", fake_client)
    monkeypatch.setattr("app.api.v1.interactions.analyze_conversation", extraction)
    created = await client.post(
        f"/api/v1/deals/{deal_id}/interactions",
        headers=headers(key),
        json={
            "title": "Acme discovery",
            "occurred_at": datetime.now(UTC).isoformat(),
            "raw_text": "The initial price is above our expectations. Our CFO must approve the budget before we sign. We prefer guided implementation support. The team will decide based on security, rollout time, and support coverage. We have not set a rollout date.",
        },
    )
    assert created.status_code == 201
    interaction_id = created.json()["id"]
    processed = await client.post(
        f"/api/v1/interactions/{interaction_id}/process", headers=headers(key)
    )
    assert processed.status_code == 200, processed.text
    insights = await client.get(
        f"/api/v1/interactions/{interaction_id}/insights", headers=headers(key)
    )
    assert len(insights.json()) == 5
    pending_retain = await client.post(
        f"/api/v1/deals/{deal_id}/memories/retain", headers=headers(key)
    )
    assert pending_retain.status_code == 200
    assert pending_retain.json()["retained"] == 0
    assert provider.retained == []

    for insight in insights.json()[:4]:
        approved = await client.post(
            f"/api/v1/insights/{insight['id']}/approve", headers=headers(key)
        )
        assert approved.status_code == 200
    assert len(provider.bank_calls) == 1
    assert len(provider.retained) == 3
    retried = await client.post(f"/api/v1/deals/{deal_id}/memories/retain", headers=headers(key))
    assert retried.status_code == 200
    assert retried.json() == {"retained": 1, "failed": 0, "skipped": 3}
    assert len(provider.retained) == 4
    retained = provider.retained[0]
    assert retained["metadata"]["interaction_id"] == interaction_id
    assert retained["document_id"].startswith("dealmind-insight-")
    assert "Acme Technologies" in retained["content"]
    assert {item["metadata"]["category"] for item in provider.retained} == {
        "objection",
        "budget",
        "preference",
        "stakeholder",
    }
    assert insights.json()[4]["review_status"] == "pending"

    detail = await client.get(f"/api/v1/deals/{deal_id}/memories", headers=headers(key))
    assert detail.status_code == 200, detail.text
    assert detail.json()["memories"][0]["time_kind"] == "historical"
    assert any(item["job_type"] == "hindsight_retain" for item in detail.json()["activity"])

    recall = await client.post(
        f"/api/v1/deals/{deal_id}/memories/recall",
        headers=headers(key),
        json={"query": "What was the initial pricing objection?"},
    )
    assert recall.status_code == 200 and recall.json()["available"] is False
    recall = await client.post(
        f"/api/v1/deals/{deal_id}/memories/recall",
        headers=headers(key),
        json={"query": "What was the initial pricing objection?"},
    )
    assert recall.status_code == 200 and recall.json()["memories"][0]["text"].startswith("Customer")
    reflect = await client.post(
        f"/api/v1/deals/{deal_id}/memories/reflect",
        headers=headers(key),
        json={"query": "Summarize the customer's concerns"},
    )
    assert reflect.status_code == 200 and reflect.json()["available"] is False
    reflect = await client.post(
        f"/api/v1/deals/{deal_id}/memories/reflect",
        headers=headers(key),
        json={"query": "Summarize the customer's concerns"},
    )
    assert reflect.status_code == 200 and "pricing" in reflect.json()["answer"]
    assert "mem_1" in reflect.json()["based_on"][0]
    activity = await client.get("/api/v1/memory/activity", headers=headers(key))
    assert activity.status_code == 200
    assert any(item["job_type"] == "hindsight_recall" for item in activity.json())
    cross_tenant = await client.get(
        f"/api/v1/deals/{deal_id}/memories",
        headers=headers(key, "user_clerk_b", "org_clerk_b"),
    )
    assert cross_tenant.status_code == 404
    monkeypatch.setenv("HINDSIGHT_API_KEY", "test-key")
    get_settings.cache_clear()
    deleted = await client.delete(f"/api/v1/deals/{deal_id}", headers=headers(key))
    assert deleted.status_code == 204, deleted.text
    assert provider.deleted_banks == [f"dealmind-deal-{acme_deal.json()['id'].replace('-', '')}"]


@pytest.mark.asyncio
async def test_hindsight_failure_is_recorded_and_approval_survives(crm_env, monkeypatch):
    client, key, ids = crm_env

    @asynccontextmanager
    async def not_configured(_settings):
        from app.integrations.hindsight.client import HindsightNotConfigured

        raise HindsightNotConfigured("missing credentials")
        yield

    async def extraction(_text, _settings):
        return (
            ExtractionResult.model_validate(
                {
                    "summary": "A pricing objection was discussed.",
                    "insights": [
                        {
                            "type": "objection",
                            "content": "Initial pricing exceeded expectations.",
                            "evidence_excerpt": "The initial price is above our expectations.",
                            "confidence": 0.96,
                            "classification": "explicit",
                        }
                    ],
                }
            ),
            "test-model",
        )

    monkeypatch.setattr("app.services.memory.hindsight_client", not_configured)
    monkeypatch.setattr("app.api.v1.interactions.analyze_conversation", extraction)
    created = await client.post(
        f"/api/v1/deals/{ids['deal_a']}/interactions",
        headers=headers(key),
        json={
            "title": "Acme pricing discussion",
            "occurred_at": datetime.now(UTC).isoformat(),
            "raw_text": "The initial price is above our expectations.",
        },
    )
    interaction_id = created.json()["id"]
    assert (
        await client.post(f"/api/v1/interactions/{interaction_id}/process", headers=headers(key))
    ).status_code == 200
    insight = (
        await client.get(f"/api/v1/interactions/{interaction_id}/insights", headers=headers(key))
    ).json()[0]
    approval = await client.post(f"/api/v1/insights/{insight['id']}/approve", headers=headers(key))
    assert approval.status_code == 200
    assert approval.json()["review_status"] == "approved"
    state = await client.get(f"/api/v1/deals/{ids['deal_a']}/memories", headers=headers(key))
    assert state.status_code == 200
    assert state.json()["empty"] is True
    assert any(
        item["status"] == "failed" and item["error_code"] == "hindsight_not_configured"
        for item in state.json()["activity"]
    )
    retry = await client.post(
        f"/api/v1/deals/{ids['deal_a']}/memories/retain", headers=headers(key)
    )
    assert retry.status_code == 503

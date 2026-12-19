from datetime import UTC, datetime, timedelta
from uuid import uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.auth import AuthContext, get_current_auth
from app.core.config import get_settings
from app.db.base import Base
from app.db.models import Customer, Deal, Organization, OrganizationMembership, User
from app.db.session import get_db_session
from app.main import app


class FakeJwks:
    def __init__(self, public_key):
        self.public_key = public_key

    def get_signing_key_from_jwt(self, token):
        return type("SigningKey", (), {"key": self.public_key})()


@pytest.fixture
async def crm_env(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setenv("CLERK_JWKS_URL", "https://example.test/jwks")
    monkeypatch.setenv("CLERK_ISSUER", "https://dealmind.test")
    monkeypatch.setenv("CLERK_AUTHORIZED_PARTIES", "http://localhost:3000")
    get_settings.cache_clear()
    monkeypatch.setattr(
        "app.core.auth._jwks_client", lambda _url: FakeJwks(private_key.public_key())
    )

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    ids = {
        "org_a": uuid4(),
        "org_b": uuid4(),
        "user_a": uuid4(),
        "user_b": uuid4(),
        "customer_a": uuid4(),
        "customer_b": uuid4(),
        "deal_a": uuid4(),
        "deal_b": uuid4(),
    }
    async with factory() as session:
        org_a = Organization(id=ids["org_a"], clerk_org_id="org_clerk_a", name="A")
        org_b = Organization(id=ids["org_b"], clerk_org_id="org_clerk_b", name="B")
        user_a = User(id=ids["user_a"], clerk_user_id="user_clerk_a")
        user_b = User(id=ids["user_b"], clerk_user_id="user_clerk_b")
        session.add_all([org_a, org_b, user_a, user_b])
        await session.flush()
        session.add_all(
            [
                OrganizationMembership(organization_id=org_a.id, user_id=user_a.id, role="admin"),
                OrganizationMembership(organization_id=org_b.id, user_id=user_b.id, role="admin"),
                Customer(id=ids["customer_a"], organization_id=org_a.id, name="Customer A"),
                Customer(id=ids["customer_b"], organization_id=org_b.id, name="Customer B"),
                Deal(
                    id=ids["deal_a"],
                    organization_id=org_a.id,
                    customer_id=ids["customer_a"],
                    name="Deal A",
                ),
                Deal(
                    id=ids["deal_b"],
                    organization_id=org_b.id,
                    customer_id=ids["customer_b"],
                    name="Deal B",
                ),
            ]
        )
        await session.commit()

    async def override_session():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = override_session
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client, private_key, ids
    app.dependency_overrides.clear()
    await engine.dispose()
    get_settings.cache_clear()


def bearer(private_key, user="user_clerk_a", org="org_clerk_a", **extra):
    claims = {
        "iss": "https://dealmind.test",
        "sub": user,
        "sid": "sess_test",
        "org_id": org,
        "iat": datetime.now(UTC),
        "exp": datetime.now(UTC) + timedelta(minutes=5),
        "azp": "http://localhost:3000",
        **extra,
    }
    return {"Authorization": f"Bearer {jwt.encode(claims, private_key, algorithm='RS256')}"}


@pytest.mark.asyncio
async def test_authentication_failures(crm_env):
    client, key, _ids = crm_env
    assert (await client.get("/api/v1/customers")).status_code == 401
    assert (
        await client.get("/api/v1/customers", headers={"Authorization": "Bearer forged"})
    ).status_code == 401
    expired = bearer(key, exp=datetime.now(UTC) - timedelta(minutes=2))
    assert (await client.get("/api/v1/customers", headers=expired)).status_code == 401
    wrong_issuer = bearer(key, iss="https://attacker.test")
    assert (await client.get("/api/v1/customers", headers=wrong_issuer)).status_code == 401
    other_party = bearer(key, azp="https://evil.test")
    assert (await client.get("/api/v1/customers", headers=other_party)).status_code == 401


@pytest.mark.asyncio
async def test_representative_cannot_delete_organization_records(crm_env):
    client, key, ids = crm_env
    app.dependency_overrides[get_current_auth] = lambda: AuthContext(
        user_id=ids["user_a"],
        organization_id=ids["org_a"],
        clerk_user_id="user_clerk_a",
        clerk_org_id="org_clerk_a",
        role="representative",
    )
    try:
        response = await client.delete(f"/api/v1/deals/{ids['deal_a']}", headers=bearer(key))
        assert response.status_code == 403
        assert (
            await client.get(f"/api/v1/deals/{ids['deal_a']}", headers=bearer(key))
        ).status_code == 200
    finally:
        app.dependency_overrides.pop(get_current_auth, None)


@pytest.mark.asyncio
async def test_customer_and_deal_crud_is_tenant_scoped(crm_env):
    client, key, ids = crm_env
    headers = bearer(key)
    customers = await client.get("/api/v1/customers", headers=headers)
    assert customers.status_code == 200
    assert [c["name"] for c in customers.json()["items"]] == ["Customer A"]
    assert (
        await client.get(f"/api/v1/customers/{ids['customer_b']}", headers=headers)
    ).status_code == 404
    assert (
        await client.patch(
            f"/api/v1/customers/{ids['customer_b']}", headers=headers, json={"name": "stolen"}
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/v1/customers/{ids['customer_b']}", headers=headers)
    ).status_code == 404

    created = await client.post(
        "/api/v1/customers",
        headers=headers,
        json={"name": "Acme", "website": "https://acme.example"},
    )
    assert created.status_code == 201
    customer_id = created.json()["id"]
    patched = await client.patch(
        f"/api/v1/customers/{customer_id}", headers=headers, json={"industry": "Technology"}
    )
    assert patched.status_code == 200 and patched.json()["industry"] == "Technology"
    assert (
        await client.get(f"/api/v1/customers/{customer_id}", headers=headers)
    ).status_code == 200
    assert (
        await client.patch(f"/api/v1/customers/{customer_id}", headers=headers, json={"name": None})
    ).status_code == 422

    cross_customer_deal = await client.post(
        "/api/v1/deals",
        headers=headers,
        json={"customer_id": str(ids["customer_b"]), "name": "Nope"},
    )
    assert cross_customer_deal.status_code == 404
    deal = await client.post(
        "/api/v1/deals",
        headers=headers,
        json={"customer_id": customer_id, "name": "Acme pilot", "amount": 12000, "currency": "usd"},
    )
    assert deal.status_code == 201
    deal_id = deal.json()["id"]
    assert deal.json()["currency"] == "USD"
    changed = await client.patch(
        f"/api/v1/deals/{deal_id}", headers=headers, json={"stage": "proposal"}
    )
    assert changed.status_code == 200 and changed.json()["stage"] == "proposal"
    assert (await client.get(f"/api/v1/deals/{deal_id}", headers=headers)).status_code == 200
    assert (
        await client.patch(f"/api/v1/deals/{deal_id}", headers=headers, json={"amount": None})
    ).status_code == 422
    assert (
        await client.get("/api/v1/deals", headers=bearer(key, "user_clerk_b", "org_clerk_b"))
    ).json()["items"][0]["name"] == "Deal B"
    assert (
        await client.get(
            f"/api/v1/deals/{deal_id}", headers=bearer(key, "user_clerk_b", "org_clerk_b")
        )
    ).status_code == 404
    assert (
        await client.patch(
            f"/api/v1/deals/{deal_id}",
            headers=bearer(key, "user_clerk_b", "org_clerk_b"),
            json={"name": "stolen"},
        )
    ).status_code == 404
    assert (
        await client.delete(
            f"/api/v1/deals/{deal_id}", headers=bearer(key, "user_clerk_b", "org_clerk_b")
        )
    ).status_code == 404
    metrics = await client.get("/api/v1/dashboard/metrics", headers=headers)
    assert metrics.status_code == 200 and metrics.json()["active_deal_count"] == 2
    assert (await client.delete(f"/api/v1/deals/{deal_id}", headers=headers)).status_code == 204
    assert (
        await client.delete(f"/api/v1/customers/{customer_id}", headers=headers)
    ).status_code == 204


@pytest.mark.asyncio
async def test_list_filters_pagination_and_validation(crm_env):
    client, key, ids = crm_env
    headers = bearer(key)
    bad_customer = await client.post("/api/v1/customers", headers=headers, json={"name": ""})
    assert bad_customer.status_code == 422
    bad_deal = await client.post(
        "/api/v1/deals",
        headers=headers,
        json={"customer_id": str(ids["customer_a"]), "name": "Bad", "amount": -1},
    )
    assert bad_deal.status_code == 422
    assert (await client.get("/api/v1/customers?page=0", headers=headers)).status_code == 422

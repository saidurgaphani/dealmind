import asyncio
from dataclasses import dataclass
from functools import lru_cache
from uuid import UUID

import httpx
import jwt
from fastapi import Depends, HTTPException, Request
from jwt import PyJWKClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import Organization, OrganizationMembership, User
from app.db.session import get_db_session


@dataclass(frozen=True)
class AuthContext:
    user_id: UUID
    organization_id: UUID
    clerk_user_id: str
    clerk_org_id: str
    role: str


def require_role(auth: AuthContext, *allowed: str) -> None:
    if auth.role not in allowed:
        raise HTTPException(
            status_code=403, detail="Your organization role cannot perform this action"
        )


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(url, cache_jwk_set=True, lifespan=300)


async def get_current_auth(
    request: Request,
    session: AsyncSession = Depends(get_db_session),  # noqa: B008
) -> AuthContext:
    authorization = request.headers.get("authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Authentication required")
    settings = get_settings()
    if not settings.clerk_jwks_url or not settings.clerk_issuer:
        raise HTTPException(status_code=503, detail="Clerk authentication is not configured")
    try:
        key = await asyncio.to_thread(
            _jwks_client(settings.clerk_jwks_url).get_signing_key_from_jwt, token
        )
        claims = jwt.decode(
            token,
            key.key,
            algorithms=["RS256"],
            issuer=settings.clerk_issuer,
            options={"require": ["exp", "iat", "iss", "sub", "sid"]},
            leeway=5,
        )
    except (jwt.PyJWTError, Exception) as exc:
        # Key retrieval failures and invalid/expired signatures are denied identically.
        if isinstance(exc, HTTPException):
            raise
        raise HTTPException(
            status_code=401, detail="Invalid or expired authentication token"
        ) from exc
    allowed = {
        origin.strip() for origin in settings.clerk_authorized_parties.split(",") if origin.strip()
    }
    if claims.get("azp") and claims["azp"] not in allowed:
        raise HTTPException(status_code=401, detail="Token was issued to an untrusted application")
    if claims.get("sts") == "pending":
        raise HTTPException(status_code=403, detail="Complete organization setup to continue")
    clerk_user_id = claims.get("sub")
    clerk_org_id = claims.get("org_id")
    if not isinstance(clerk_user_id, str) or not isinstance(clerk_org_id, str):
        raise HTTPException(status_code=403, detail="Select an organization to access DealMind")
    query = (
        select(User.id, Organization.id, OrganizationMembership.role)
        .join(OrganizationMembership, OrganizationMembership.user_id == User.id)
        .join(Organization, Organization.id == OrganizationMembership.organization_id)
        .where(User.clerk_user_id == clerk_user_id, Organization.clerk_org_id == clerk_org_id)
    )
    membership = (await session.execute(query)).first()
    if membership is None and settings.clerk_secret_key:
        try:
            membership = await _sync_membership(
                session, settings.clerk_secret_key.get_secret_value(), clerk_user_id, clerk_org_id
            )
        except (httpx.HTTPError, ValueError, KeyError, IntegrityError) as exc:
            await session.rollback()
            raise HTTPException(
                status_code=503, detail="Could not resolve organization membership"
            ) from exc
    if membership is None:
        raise HTTPException(
            status_code=403, detail="You are not a member of this DealMind organization"
        )
    role = membership[2]
    return AuthContext(
        user_id=membership[0],
        organization_id=membership[1],
        clerk_user_id=clerk_user_id,
        clerk_org_id=clerk_org_id,
        role=role,
    )


async def _sync_membership(
    session: AsyncSession, secret_key: str, clerk_user_id: str, clerk_org_id: str
):
    """Mirror verified Clerk identities after checking membership with Clerk's Backend API."""
    headers = {"Authorization": f"Bearer {secret_key}"}
    async with httpx.AsyncClient(
        base_url="https://api.clerk.com/v1", headers=headers, timeout=5.0
    ) as client:
        memberships_response = await client.get(
            f"/users/{clerk_user_id}/organization_memberships", params={"limit": 500}
        )
        memberships_response.raise_for_status()
        records = memberships_response.json().get("data", [])
        clerk_membership = next(
            (item for item in records if item.get("organization", {}).get("id") == clerk_org_id),
            None,
        )
        if clerk_membership is None:
            return None
        organization_response = await client.get(f"/organizations/{clerk_org_id}")
        organization_response.raise_for_status()
        organization_data = organization_response.json()
        user_response = await client.get(f"/users/{clerk_user_id}")
        user_response.raise_for_status()
        user_data = user_response.json()
    organization = await session.scalar(
        select(Organization).where(Organization.clerk_org_id == clerk_org_id)
    )
    if organization is None:
        organization = Organization(clerk_org_id=clerk_org_id, name=organization_data["name"])
        session.add(organization)
        await session.flush()
    user = await session.scalar(select(User).where(User.clerk_user_id == clerk_user_id))
    if user is None:
        primary_email = next(
            (
                address["email_address"]
                for address in user_data.get("email_addresses", [])
                if address.get("id") == user_data.get("primary_email_address_id")
            ),
            None,
        )
        user = User(
            clerk_user_id=clerk_user_id,
            email=primary_email,
            name=" ".join(filter(None, [user_data.get("first_name"), user_data.get("last_name")]))
            or None,
        )
        session.add(user)
        await session.flush()
    local_membership = await session.scalar(
        select(OrganizationMembership).where(
            OrganizationMembership.organization_id == organization.id,
            OrganizationMembership.user_id == user.id,
        )
    )
    if local_membership is None:
        raw_role = clerk_membership.get("role", "org:member").split(":")[-1]
        role = "owner" if raw_role in {"admin", "owner"} else raw_role
        session.add(
            OrganizationMembership(organization_id=organization.id, user_id=user.id, role=role)
        )
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
    return (
        await session.execute(
            select(User.id, Organization.id, OrganizationMembership.role)
            .join(OrganizationMembership, OrganizationMembership.user_id == User.id)
            .join(Organization, Organization.id == OrganizationMembership.organization_id)
            .where(User.clerk_user_id == clerk_user_id, Organization.clerk_org_id == clerk_org_id)
        )
    ).first()

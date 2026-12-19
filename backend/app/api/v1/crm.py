from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import AuthContext, get_current_auth, require_role
from app.core.config import get_settings
from app.db.models import Customer, Deal, Interaction, OrganizationMembership
from app.db.session import get_db_session
from app.schemas.crm import (
    CustomerCreate,
    CustomerPatch,
    CustomerRead,
    DealCreate,
    DealPatch,
    DealRead,
    DealStage,
    DealStatus,
    Page,
)
from app.services.memory import MemoryUnavailable, delete_deal_memory
from app.services.uploads import delete_private_uploads

router = APIRouter()
Db = Annotated[AsyncSession, Depends(get_db_session)]
Auth = Annotated[AuthContext, Depends(get_current_auth)]


@router.post("/customers", response_model=CustomerRead, status_code=201)
async def create_customer(body: CustomerCreate, db: Db, auth: Auth):
    row = Customer(
        organization_id=auth.organization_id,
        name=body.name,
        website=str(body.website) if body.website else None,
        industry=body.industry,
        notes=body.notes,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


@router.get("/customers", response_model=Page[CustomerRead])
async def list_customers(
    db: Db,
    auth: Auth,
    search: str | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    sort: Literal["name", "created_at", "industry"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
):
    filters = [Customer.organization_id == auth.organization_id]
    if search:
        term = f"%{search.strip()}%"
        filters.append(or_(Customer.name.ilike(term), Customer.industry.ilike(term)))
    total = await db.scalar(select(func.count()).select_from(Customer).where(*filters)) or 0
    column = getattr(Customer, sort)
    stmt = (
        select(Customer)
        .where(*filters)
        .order_by(column.asc() if order == "asc" else column.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return {
        "items": (await db.scalars(stmt)).all(),
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/customers/{customer_id}", response_model=CustomerRead)
async def get_customer(customer_id: UUID, db: Db, auth: Auth):
    row = await db.scalar(
        select(Customer).where(
            Customer.id == customer_id, Customer.organization_id == auth.organization_id
        )
    )
    if not row:
        raise HTTPException(404, "Customer not found")
    return row


@router.patch("/customers/{customer_id}", response_model=CustomerRead)
async def update_customer(customer_id: UUID, body: CustomerPatch, db: Db, auth: Auth):
    row = await db.scalar(
        select(Customer).where(
            Customer.id == customer_id, Customer.organization_id == auth.organization_id
        )
    )
    if not row:
        raise HTTPException(404, "Customer not found")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(row, key, str(value) if key == "website" and value else value)
    await db.commit()
    await db.refresh(row)
    return row


@router.delete("/customers/{customer_id}", status_code=204)
async def delete_customer(customer_id: UUID, db: Db, auth: Auth):
    require_role(auth, "owner", "manager", "admin")
    row = await db.scalar(
        select(Customer).where(
            Customer.id == customer_id, Customer.organization_id == auth.organization_id
        )
    )
    if not row:
        raise HTTPException(404, "Customer not found")
    deal_ids = list(
        (
            await db.scalars(
                select(Deal.id).where(
                    Deal.customer_id == row.id,
                    Deal.organization_id == auth.organization_id,
                )
            )
        ).all()
    )
    banks = list(
        (
            await db.scalars(
                select(Deal.hindsight_bank_id).where(
                    Deal.customer_id == row.id,
                    Deal.organization_id == auth.organization_id,
                    Deal.hindsight_bank_id.is_not(None),
                )
            )
        ).all()
    )
    try:
        for bank_id in banks:
            await delete_deal_memory(get_settings(), bank_id)
    except MemoryUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    file_keys = list(
        (
            await db.scalars(
                select(Interaction.file_key).where(
                    Interaction.organization_id == auth.organization_id,
                    Interaction.deal_id.in_(deal_ids or [None]),
                    Interaction.file_key.is_not(None),
                )
            )
        ).all()
    )
    await db.delete(row)
    await db.commit()
    delete_private_uploads(get_settings(), file_keys)
    return Response(status_code=204)


@router.post("/deals", response_model=DealRead, status_code=201)
async def create_deal(body: DealCreate, db: Db, auth: Auth):
    if body.status != "open":
        raise HTTPException(
            422, "Create deals as open and record closure through the outcomes workflow"
        )
    customer = await db.scalar(
        select(Customer.id).where(
            Customer.id == body.customer_id, Customer.organization_id == auth.organization_id
        )
    )
    if not customer:
        raise HTTPException(404, "Customer not found")
    owner = body.owner_user_id or auth.user_id
    permitted = await db.scalar(
        select(OrganizationMembership.id).where(
            OrganizationMembership.organization_id == auth.organization_id,
            OrganizationMembership.user_id == owner,
        )
    )
    if not permitted:
        raise HTTPException(422, "Deal owner must belong to this organization")
    row = Deal(
        **body.model_dump(exclude={"owner_user_id", "currency"}),
        organization_id=auth.organization_id,
        owner_user_id=owner,
        currency=body.currency.upper(),
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


@router.get("/deals", response_model=Page[DealRead])
async def list_deals(
    db: Db,
    auth: Auth,
    search: str | None = None,
    stage: DealStage | None = None,
    status_filter: Annotated[DealStatus | None, Query(alias="status")] = None,
    customer_id: UUID | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    sort: Literal["name", "created_at", "amount", "expected_close_date", "stage"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
):
    filters = [Deal.organization_id == auth.organization_id]
    if search:
        filters.append(Deal.name.ilike(f"%{search.strip()}%"))
    if stage:
        filters.append(Deal.stage == stage)
    if status_filter:
        filters.append(Deal.status == status_filter)
    if customer_id:
        filters.append(Deal.customer_id == customer_id)
    total = await db.scalar(select(func.count()).select_from(Deal).where(*filters)) or 0
    column = getattr(Deal, sort)
    stmt = (
        select(Deal)
        .where(*filters)
        .order_by(column.asc() if order == "asc" else column.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return {
        "items": (await db.scalars(stmt)).all(),
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/deals/{deal_id}", response_model=DealRead)
async def get_deal(deal_id: UUID, db: Db, auth: Auth):
    row = await db.scalar(
        select(Deal).where(Deal.id == deal_id, Deal.organization_id == auth.organization_id)
    )
    if not row:
        raise HTTPException(404, "Deal not found")
    return row


@router.patch("/deals/{deal_id}", response_model=DealRead)
async def update_deal(deal_id: UUID, body: DealPatch, db: Db, auth: Auth):
    row = await db.scalar(
        select(Deal).where(Deal.id == deal_id, Deal.organization_id == auth.organization_id)
    )
    if not row:
        raise HTTPException(404, "Deal not found")
    changes = body.model_dump(exclude_unset=True)
    if "status" in changes and changes["status"] != row.status:
        raise HTTPException(409, "Record deal closure through the outcomes workflow")
    if "customer_id" in changes:
        customer = await db.scalar(
            select(Customer.id).where(
                Customer.id == changes["customer_id"],
                Customer.organization_id == auth.organization_id,
            )
        )
        if not customer:
            raise HTTPException(404, "Customer not found")
    if changes.get("owner_user_id"):
        permitted = await db.scalar(
            select(OrganizationMembership.id).where(
                OrganizationMembership.organization_id == auth.organization_id,
                OrganizationMembership.user_id == changes["owner_user_id"],
            )
        )
        if not permitted:
            raise HTTPException(422, "Deal owner must belong to this organization")
    if changes.get("currency"):
        changes["currency"] = changes["currency"].upper()
    for key, value in changes.items():
        setattr(row, key, value)
    await db.commit()
    await db.refresh(row)
    return row


@router.delete("/deals/{deal_id}", status_code=204)
async def delete_deal(deal_id: UUID, db: Db, auth: Auth):
    require_role(auth, "owner", "manager", "admin")
    row = await db.scalar(
        select(Deal).where(Deal.id == deal_id, Deal.organization_id == auth.organization_id)
    )
    if not row:
        raise HTTPException(404, "Deal not found")
    if row.hindsight_bank_id:
        try:
            await delete_deal_memory(get_settings(), row.hindsight_bank_id)
        except MemoryUnavailable as exc:
            raise HTTPException(503, str(exc)) from exc
    file_keys = list(
        (
            await db.scalars(
                select(Interaction.file_key).where(
                    Interaction.deal_id == row.id,
                    Interaction.organization_id == auth.organization_id,
                    Interaction.file_key.is_not(None),
                )
            )
        ).all()
    )
    await db.delete(row)
    await db.commit()
    delete_private_uploads(get_settings(), file_keys)
    return Response(status_code=204)

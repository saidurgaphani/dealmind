from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Generic, Literal, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, StringConstraints, model_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class CustomerCreate(BaseModel):
    name: Name
    website: HttpUrl | None = None
    industry: Annotated[str, StringConstraints(max_length=120)] | None = None
    notes: Annotated[str, StringConstraints(max_length=5000)] | None = None


class CustomerPatch(BaseModel):
    name: Name | None = None
    website: HttpUrl | None = None
    industry: Annotated[str, StringConstraints(max_length=120)] | None = None
    notes: Annotated[str, StringConstraints(max_length=5000)] | None = None

    @model_validator(mode="after")
    def require_name_when_supplied(self):
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("name cannot be null")
        return self


class CustomerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


DealStage = Literal[
    "qualification",
    "discovery",
    "evaluation",
    "proposal",
    "negotiation",
    "closed_won",
    "closed_lost",
]
DealStatus = Literal["open", "won", "lost", "no_decision"]
T = TypeVar("T")


class DealCreate(BaseModel):
    customer_id: UUID
    name: Name
    stage: DealStage = "qualification"
    status: DealStatus = "open"
    amount: Decimal = Field(default=Decimal(0), ge=0, max_digits=14, decimal_places=2)
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Za-z]{3}$")] = "USD"
    expected_close_date: date | None = None
    owner_user_id: UUID | None = None


class DealPatch(BaseModel):
    customer_id: UUID | None = None
    name: Name | None = None
    stage: DealStage | None = None
    status: DealStatus | None = None
    amount: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Za-z]{3}$")] | None = None
    expected_close_date: date | None = None
    owner_user_id: UUID | None = None

    @model_validator(mode="after")
    def require_non_nullable_fields(self):
        for key in ("customer_id", "name", "stage", "status", "amount", "currency"):
            if key in self.model_fields_set and getattr(self, key) is None:
                raise ValueError(f"{key} cannot be null")
        return self


class DealRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    customer_id: UUID
    name: str
    stage: str
    status: str
    amount: Decimal
    currency: str
    expected_close_date: date | None
    owner_user_id: UUID | None
    created_at: datetime
    updated_at: datetime


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class DashboardMetrics(BaseModel):
    customer_count: int
    active_deal_count: int
    pipeline_amount: Decimal
    won_amount: Decimal
    deals_by_stage: dict[str, int]
    won_deal_count: int = 0
    lost_deal_count: int = 0
    no_decision_deal_count: int = 0
    conversion_rate: float = 0
    average_deal_value: Decimal = Decimal(0)
    recent_interaction_count: int = 0
    follow_ups_due: int = 0


class StagePipeline(BaseModel):
    stage: str
    deal_count: int
    pipeline_value: Decimal


class DashboardPipeline(BaseModel):
    total_pipeline_value: Decimal
    active_deal_count: int
    stages: list[StagePipeline]


class DashboardActivity(BaseModel):
    recent_interactions: list[dict]
    recent_outcomes: list[dict]
    follow_ups_due: list[dict]

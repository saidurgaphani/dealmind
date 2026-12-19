from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

OutcomeKind = Literal["won", "lost", "no_decision"]


class DealOutcomeCreate(BaseModel):
    outcome: OutcomeKind
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=4000)]
    customer_feedback: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=6000)] | None
    ) = None
    final_deal_value: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    winning_factors: list[
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    ] = Field(default_factory=list, max_length=30)
    lost_reasons: list[
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    ] = Field(default_factory=list, max_length=30)
    competitor_involvement: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None
    ) = None

    @model_validator(mode="after")
    def normalize_outcome_fields(self):
        if self.outcome == "won" and self.lost_reasons:
            raise ValueError("A won outcome cannot include lost reasons")
        if self.outcome == "lost" and self.winning_factors:
            raise ValueError("A lost outcome cannot include winning factors")
        return self


class DealOutcomeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    deal_id: UUID
    outcome: OutcomeKind
    reason: str | None
    customer_feedback: str | None
    final_deal_value: Decimal | None
    winning_factors: list[str]
    lost_reasons: list[str]
    competitor_involvement: str | None
    summary: str
    recorded_by: UUID
    recorded_at: datetime
    memory_status: str = "not_started"
    memory_error: str | None = None


class FollowUpTaskCreate(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=500)]
    due_at: datetime

    @field_validator("due_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("due_at must include a timezone")
        return value


class FollowUpTaskPatch(BaseModel):
    status: Literal["open", "completed", "cancelled"]


class FollowUpTaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    deal_id: UUID
    title: str
    due_at: datetime
    status: str
    created_by: UUID
    created_at: datetime
    updated_at: datetime

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=250)]
InsightType = Literal[
    "customer_requirement",
    "objection",
    "preference",
    "stakeholder",
    "budget",
    "timeline",
    "commitment",
    "competitor",
    "risk",
    "action_item",
    "unknown",
]


class InteractionCreate(BaseModel):
    title: ShortText
    occurred_at: datetime
    raw_text: Annotated[str, StringConstraints(min_length=1, max_length=200_000)]


class InteractionUpload(BaseModel):
    title: ShortText
    occurred_at: datetime


class InteractionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    deal_id: UUID
    source: str
    title: str
    occurred_at: datetime
    raw_text: str | None
    extracted_text: str
    summary: str | None
    processing_status: str
    processing_error: str | None
    created_by: UUID
    model_name: str | None
    extraction_version: str | None
    processed_at: datetime | None
    attempt_count: int
    created_at: datetime
    updated_at: datetime


class InteractionListRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    deal_id: UUID
    source: str
    title: str
    occurred_at: datetime
    summary: str | None
    processing_status: str
    processing_error: str | None
    attempt_count: int
    created_at: datetime
    updated_at: datetime


class InsightDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: InsightType
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
    evidence_excerpt: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
    ]
    confidence: float = Field(ge=0, le=1)
    classification: Literal["explicit", "inferred"]


class ExtractionResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    summary: Annotated[str, StringConstraints(max_length=5000)]
    insights: list[InsightDraft] = Field(max_length=150)


class InsightPatch(BaseModel):
    type: InsightType | None = None
    content: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
        | None
    ) = None
    evidence_excerpt: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
        | None
    ) = None
    confidence: float | None = Field(default=None, ge=0, le=1)
    classification: Literal["explicit", "inferred"] | None = None

    @model_validator(mode="after")
    def require_changes(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be supplied")
        if any(getattr(self, key) is None for key in self.model_fields_set):
            raise ValueError("Insight fields cannot be null")
        return self


class InsightRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    interaction_id: UUID
    insight_type: str
    content: str
    evidence_excerpt: str
    confidence: float
    classification: str
    review_status: str
    reviewed_by: UUID | None
    reviewed_at: datetime | None
    created_at: datetime
    updated_at: datetime

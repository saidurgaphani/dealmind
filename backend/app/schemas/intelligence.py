from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class EvidenceReference(BaseModel):
    source_type: Literal[
        "crm", "interaction", "approved_insight", "memory", "organization_outcome_analytics"
    ]
    source_id: str = Field(min_length=1, max_length=120)
    excerpt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]


class GroundedItem(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]
    classification: Literal[
        "known_current_fact", "historical_fact", "inference", "suggested_action"
    ]
    evidence: list[EvidenceReference] = Field(max_length=8)
    uncertainty: str = Field(max_length=500)


class BriefingContent(BaseModel):
    customer_overview: list[GroundedItem]
    previous_conversation_summary: list[GroundedItem]
    current_requirements: list[GroundedItem]
    historical_objections: list[GroundedItem]
    customer_preferences: list[GroundedItem]
    stakeholders_and_decision_criteria: list[GroundedItem]
    outstanding_commitments: list[GroundedItem]
    deal_risks: list[GroundedItem]
    meeting_objectives: list[GroundedItem]
    talking_points: list[GroundedItem]
    recommended_next_actions: list[GroundedItem]


class BriefingRead(BaseModel):
    deal_id: UUID
    customer_name: str
    briefing: BriefingContent
    memory_available: bool
    mode: Literal["memory", "latest_interaction_only"]
    memory_disclosure: str
    generated_at: datetime
    model: str


class BriefingRequest(BaseModel):
    mode: Literal["memory", "latest_interaction_only"] = "memory"


class ObjectionRequest(BaseModel):
    objection: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=3, max_length=3000)
    ]


class RecommendationGenerated(BaseModel):
    response: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)
    ]
    rationale: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)
    ]
    evidence: list[EvidenceReference] = Field(max_length=12)
    uncertainties: list[str] = Field(max_length=12)


class RecommendationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    deal_id: UUID
    objection: str
    response: str
    rationale: str
    evidence: list[EvidenceReference]
    uncertainties: list[str]
    created_at: datetime


class FollowUpDraftRequest(BaseModel):
    draft_id: UUID | None = None
    regenerate: bool = False
    content: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=12000)]
        | None
    ) = None
    recipient_name: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None
    ) = None

    @model_validator(mode="after")
    def validate_edit_target(self):
        if self.content is not None and self.draft_id is None and not self.regenerate:
            raise ValueError("draft_id is required when saving edited content")
        return self


class FollowUpDraftRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    deal_id: UUID
    content: str
    evidence: list[EvidenceReference]
    created_at: datetime
    updated_at: datetime

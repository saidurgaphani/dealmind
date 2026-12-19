from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field


class MemoryQuery(BaseModel):
    query: str = Field(min_length=3, max_length=2000)


class MemoryRetainRequest(BaseModel):
    insight_ids: list[UUID] | None = Field(default=None, max_length=100)


class MemoryResult(BaseModel):
    id: str
    text: str
    type: str | None = None
    context: str | None = None
    entities: list[str] = Field(default_factory=list)
    mentioned_at: datetime | None = None
    source_interaction_id: UUID | None = None
    category: str | None = None
    time_kind: Literal["historical", "current"] = "historical"


class MemoryOperationRead(BaseModel):
    id: UUID
    interaction_id: UUID | None
    job_type: str
    status: str
    attempt: int
    error_code: str | None
    error_message: str | None
    metadata_json: dict[str, Any] | None
    started_at: datetime
    finished_at: datetime | None
    created_at: datetime


class DealMemoriesRead(BaseModel):
    memories: list[MemoryResult]
    activity: list[MemoryOperationRead]
    available: bool
    enabled: bool
    empty: bool
    message: str | None = None


class RecallRead(BaseModel):
    memories: list[MemoryResult]
    available: bool = True
    empty: bool
    message: str | None = None


class ReflectRead(BaseModel):
    answer: str
    based_on: list[str] = Field(default_factory=list)
    available: bool = True
    empty: bool
    message: str | None = None

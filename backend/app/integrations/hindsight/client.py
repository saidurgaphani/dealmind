"""Authenticated async Hindsight SDK client construction."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from hindsight_client import Hindsight

from app.core.config import Settings


class HindsightNotConfigured(RuntimeError):
    pass


@asynccontextmanager
async def hindsight_client(settings: Settings) -> AsyncIterator[Hindsight]:
    if not settings.hindsight_api_key or not settings.hindsight_base_url:
        raise HindsightNotConfigured("Hindsight Cloud credentials are not configured")
    client = Hindsight(
        base_url=settings.hindsight_base_url.rstrip("/"),
        api_key=settings.hindsight_api_key.get_secret_value(),
        timeout=30.0,
    )
    try:
        yield client
    finally:
        await client.aclose()

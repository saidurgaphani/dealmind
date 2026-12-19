import asyncio
import logging

from fastapi import APIRouter, Request
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncEngine

from app.core.config import get_settings
from app.core.errors import error_response

router = APIRouter()
logger = logging.getLogger("dealmind.health")


@router.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "dealmind-api", "version": "v1"}


@router.get("/health/database", tags=["health"])
async def database_health(request: Request) -> dict[str, str]:
    engine: AsyncEngine | None = getattr(request.app.state, "db_engine", None)
    if engine is None:
        return error_response(
            request,
            status_code=503,
            code="database_not_configured",
            message="DATABASE_URL is not configured",
        )
    try:
        async with asyncio.timeout(get_settings().db_health_timeout_seconds):
            async with engine.connect() as connection:
                await connection.execute(text("SELECT 1"))
    except TimeoutError:
        logger.warning("health.database_timeout", extra={"request_id": request.state.request_id})
        return error_response(
            request,
            status_code=503,
            code="database_unavailable",
            message="Database health check timed out",
        )
    except SQLAlchemyError:
        logger.exception(
            "health.database_unavailable", extra={"request_id": request.state.request_id}
        )
        return error_response(
            request,
            status_code=503,
            code="database_unavailable",
            message="Database is unavailable",
        )
    return {"status": "ok", "database": "ok"}

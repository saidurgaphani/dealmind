import pytest
from pydantic import SecretStr, ValidationError

from app.core.config import Settings


def test_database_urls_use_asyncpg_driver() -> None:
    settings = Settings(database_url=SecretStr("postgresql://app:secret@db.example/app"))
    assert settings.async_database_url == "postgresql+asyncpg://app:secret@db.example/app"


def test_cors_origins_are_trimmed_and_explicit() -> None:
    settings = Settings(api_cors_origins=" http://localhost:3000/ , https://app.example.com ")
    assert settings.cors_origins == ["http://localhost:3000", "https://app.example.com"]


def test_wildcard_cors_origin_is_rejected() -> None:
    with pytest.raises(ValidationError):
        Settings(api_cors_origins="*")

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


def test_production_requires_provider_credentials_and_https_origins() -> None:
    with pytest.raises(ValidationError, match="Production configuration is missing"):
        Settings(environment="production")

    settings = Settings(
        environment="production",
        database_url=SecretStr("postgresql+asyncpg://app:secret@db.example/app"),
        api_cors_origins="https://app.example.com",
        clerk_secret_key=SecretStr("sk_test_server_only"),
        clerk_jwks_url="https://clerk.example.com/.well-known/jwks.json",
        clerk_issuer="https://clerk.example.com",
        clerk_authorized_parties="https://app.example.com",
        groq_api_key=SecretStr("gsk_test_server_only"),
        hindsight_api_key=SecretStr("hsk_test_server_only"),
    )
    assert settings.environment == "production"

    with pytest.raises(ValidationError, match="must use HTTPS"):
        Settings(
            environment="production",
            database_url=SecretStr("postgresql+asyncpg://app:secret@db.example/app"),
            api_cors_origins="https://app.example.com,http://localhost:3000",
            clerk_secret_key=SecretStr("sk_test_server_only"),
            clerk_jwks_url="https://clerk.example.com/.well-known/jwks.json",
            clerk_issuer="https://clerk.example.com",
            clerk_authorized_parties="https://app.example.com",
            groq_api_key=SecretStr("gsk_test_server_only"),
            hindsight_api_key=SecretStr("hsk_test_server_only"),
        )

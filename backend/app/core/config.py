from functools import lru_cache

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "DealMind API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: SecretStr | None = None
    db_health_timeout_seconds: float = 3.0
    api_cors_origins: str = "http://localhost:3000"
    log_level: str = "INFO"
    clerk_secret_key: SecretStr | None = None
    clerk_jwks_url: str | None = None
    groq_api_key: SecretStr | None = None
    groq_model: str | None = None
    hindsight_api_key: SecretStr | None = None
    hindsight_base_url: str | None = None

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        env_ignore_empty=True,
    )

    @field_validator("api_cors_origins")
    @classmethod
    def require_explicit_origins(cls, value: str) -> str:
        origins = [origin.strip().rstrip("/") for origin in value.split(",") if origin.strip()]
        if not origins or "*" in origins:
            raise ValueError("CORS origins must be an explicit comma-separated allow list")
        return ",".join(origins)

    @field_validator("log_level")
    @classmethod
    def validate_log_level(cls, value: str) -> str:
        normalized = value.upper()
        if normalized not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
            raise ValueError("LOG_LEVEL must be DEBUG, INFO, WARNING, ERROR, or CRITICAL")
        return normalized

    @field_validator("db_health_timeout_seconds")
    @classmethod
    def validate_db_timeout(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("DB_HEALTH_TIMEOUT_SECONDS must be greater than zero")
        return value

    @property
    def cors_origins(self) -> list[str]:
        return self.api_cors_origins.split(",")

    @property
    def async_database_url(self) -> str | None:
        if self.database_url is None:
            return None
        url = self.database_url.get_secret_value()
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+asyncpg://", 1)
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+asyncpg://", 1)
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()

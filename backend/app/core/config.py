from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "DealMind API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: str | None = None
    clerk_secret_key: str | None = None
    clerk_jwks_url: str | None = None
    groq_api_key: str | None = None
    hindsight_api_key: str | None = None
    hindsight_base_url: str = "https://api.hindsight.vectorize.io"
    api_cors_origins: str = "http://localhost:3000"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.api_cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

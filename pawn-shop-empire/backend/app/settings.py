from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All deployment-specific values. Secrets come only from the environment."""

    model_config = SettingsConfigDict(env_prefix="PSE_", extra="ignore")

    database_url: str = "postgresql+asyncpg://pse_app:pse@localhost/pse"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret: str = Field(min_length=32)
    access_token_minutes: int = 60
    refresh_token_days: int = 180

    admin_user: str = "admin"
    admin_password_hash: str = ""  # argon2; empty disables the admin area

    google_package_name: str = "com.pawnshopempire.game"
    google_service_account_file: str = ""  # empty: Google purchases stay pending, never granted

    apple_bundle_id: str = "com.pawnshopempire.game"
    apple_issuer_id: str = ""
    apple_key_id: str = ""
    apple_private_key_file: str = ""
    apple_root_cert_file: str = ""  # Apple Root CA - G3
    apple_allow_sandbox: bool = True  # App Review buys through the sandbox

    offline_grace_days: int = 30
    config_grace_days: int = 14
    analytics_retention_days: int = 400

    @field_validator("jwt_secret")
    @classmethod
    def no_placeholder(cls, v: str) -> str:
        if "change-me" in v.lower():
            raise ValueError("PSE_JWT_SECRET still has its placeholder value")
        return v


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]

"""Application configuration loaded from environment variables."""

from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # Database
    database_url: str = "postgresql+asyncpg://swiftpay:swiftpay_secret_2024@db:5432/swiftpay"
    database_url_sync: str = "postgresql://swiftpay:swiftpay_secret_2024@db:5432/swiftpay"

    # Supabase
    supabase_url: str = "http://localhost:8000"
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    # Backend
    backend_secret_key: str = "change-me-to-a-random-secret-key"
    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    backend_cors_origins: str = "http://localhost:5173,http://localhost:3000"

    # PDA System
    pda_system_url: str = "http://pda-mock:9000"
    pda_api_key: str = ""

    # Stripe
    stripe_secret_key: str = ""
    stripe_publishable_key: str = ""
    stripe_webhook_secret: str = ""

    # App
    app_name: str = "SwiftPay"
    app_url: str = "http://localhost:5173"
    debug: bool = True

    class Config:
        env_file = ".env"
        case_sensitive = False


@lru_cache()
def get_settings() -> Settings:
    return Settings()

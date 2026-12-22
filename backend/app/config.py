from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL, make_url

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database (MySQL 8.0 primary)
    DB_HOST: str = "localhost"
    DB_PORT: int = 3306
    DB_NAME: str = "api_security_db"
    DB_USER: str = "security_user"
    DB_PASSWORD: str = ""
    DATABASE_URL_OVERRIDE: str = ""

    # Security / JWT
    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    MAX_LOGIN_ATTEMPTS: int = 5
    LOCKOUT_MINUTES: int = 15

    # Origins & App
    FRONTEND_URL: str = "http://localhost:5173"
    BACKEND_URL: str = "http://127.0.0.1:8000"
    DEBUG: bool = False
    APP_NAME: str = "SENTINEL"
    APP_TAGLINE: str = "Secure. Monitor. Protect."
    API_V1_PREFIX: str = "/api/v1"

    # Proxy, cookies, telemetry
    TRUSTED_PROXIES: str = "127.0.0.1,::1"
    COOKIE_SECURE: bool = False
    METRICS_API_TOKEN: str = ""
    LOG_LEVEL: str = "INFO"
    MAX_REQUEST_BODY_BYTES: int = 1_048_576  # 1 MB

    # Default rate limits
    DEFAULT_LOGIN_LIMIT: str = "5/minute"
    DEFAULT_REGISTER_LIMIT: str = "3/minute"
    DEFAULT_GENERAL_LIMIT: str = "100/minute"
    DEFAULT_SENSITIVE_LIMIT: str = "10/minute"

    @computed_field
    @property
    def effective_jwt_secret(self) -> str:
        if self.JWT_SECRET_KEY and len(self.JWT_SECRET_KEY.strip()) >= 16:
            return self.JWT_SECRET_KEY.strip()
        return _PROCESS_EPHEMERAL_SECRET

    @property
    def sqlalchemy_url(self) -> URL:
        """Build MySQL 8.0 URL via SQLAlchemy URL.create; allow override only for isolated tests."""
        if self.DATABASE_URL_OVERRIDE:
            return make_url(self.DATABASE_URL_OVERRIDE)
        return URL.create(
            drivername="mysql+pymysql",
            username=self.DB_USER,
            password=self.DB_PASSWORD,
            host=self.DB_HOST,
            port=int(self.DB_PORT),
            database=self.DB_NAME,
            query={"charset": "utf8mb4"},
        )

    @computed_field
    @property
    def is_mysql(self) -> bool:
        return self.sqlalchemy_url.get_backend_name() == "mysql"

    @computed_field
    @property
    def trusted_proxy_list(self) -> List[str]:
        return [p.strip() for p in self.TRUSTED_PROXIES.split(",") if p.strip()]

    @computed_field
    @property
    def cors_origins(self) -> List[str]:
        origins = {
            self.FRONTEND_URL.rstrip("/"),
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        }
        return sorted(o for o in origins if o)


_PROCESS_EPHEMERAL_SECRET = secrets.token_urlsafe(48)


@lru_cache
def get_settings() -> Settings:
    return Settings()

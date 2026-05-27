"""
Plant Registration App - configuration.
Reads values from .env via pydantic-settings.
"""
from __future__ import annotations
from typing import List
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # APISETU credentials (forwarded on every upstream call)
    APISETU_API_KEY:    str = ""
    APISETU_CLIENT_ID:  str = ""

    # Upstream URLs
    CDN_BASE_URL:   str = "https://cdn.lokos.in"
    LOKOS_BASE_URL: str = "https://apisetu.gov.in/mord/lokos"

    # Default state (Assam)
    STATE_ID:    str = "04"   # numeric - used in CDN paths
    STATE_SHORT: str = "AS"   # 2-letter - used in entity API paths

    # Redis
    REDIS_URL: str = "redis://localhost:6379/1"

    # SQLite (local dev / fallback when MYSQL_HOST is empty)
    DB_PATH: str = "registrations.db"

    # MySQL (production on AWS EC2 / RDS)
    MYSQL_HOST:     str = ""
    MYSQL_PORT:     int = 3306
    MYSQL_USER:     str = ""
    MYSQL_PASSWORD: str = ""
    MYSQL_DB:       str = "plantreg"

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
    ]

    # Auth (JWT)
    JWT_SECRET:  str = "change-me-in-production-use-a-long-random-string"
    JWT_ALGO:    str = "HS256"
    JWT_EXPIRE_HOURS: int = 12

    # Shared login passwords (no per-user accounts needed)
    OFFICER_PASSWORD: str = "Asrlm@2026"   # block + district officers
    SMMU_PASSWORD:    str = "Nrlm@2026"    # state / SMMU

    # Tuning
    UPSTREAM_TIMEOUT: float = 60.0
    VERIFY_SSL:       bool  = False   # APISETU uses self-signed cert chain

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


settings = Settings()

from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # App
    APP_NAME: str = "GriefBridge API"
    DEBUG: bool = False
    API_VERSION: str = "v1"

    # Database — Neon PostgreSQL (free tier)
    # Get connection string from https://neon.tech
    DATABASE_URL: str = "postgresql+asyncpg://user:password@ep-xxx.neon.tech/griefbridge?ssl=require"

    # Google Gemini (FREE — get key at https://aistudio.google.com/app/apikey)
    GEMINI_API_KEY: str = ""

    # Auth (Clerk JWT verification — FREE)
    CLERK_SECRET_KEY: Optional[str] = None

    # File Storage (Cloudflare R2 — FREE 10GB tier)
    R2_ACCOUNT_ID: Optional[str] = None
    R2_ACCESS_KEY_ID: Optional[str] = None
    R2_SECRET_ACCESS_KEY: Optional[str] = None
    R2_BUCKET_NAME: str = "griefbridge-uploads"
    R2_PUBLIC_URL: Optional[str] = None

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"

    # Upload limits
    MAX_FILE_SIZE_MB: int = 50

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()

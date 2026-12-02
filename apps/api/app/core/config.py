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
    # Used for scanned-document OCR and the memorial profile. Change here if Google retires it.
    GEMINI_MODEL: str = "gemini-3.8-flash"
    # Tried in order when GEMINI_MODEL is overloaded (503) or out of quota (429). Comma-separated.
    GEMINI_FALLBACK_MODELS: str = "gemini-3.5-flash-lite,gemini-3.6-flash"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"

    # Groq (FREE tier — get key at https://console.groq.com/keys)
    # Used for audio transcription (Whisper) and document extraction.
    GROQ_API_KEY: str = ""
    GROQ_CHAT_MODEL: str = "openai/gpt-oss-120b"
    GROQ_WHISPER_MODEL: str = "whisper-large-v3-turbo"

    # Auth (Clerk JWT verification — FREE)
    # The publishable key encodes the Clerk domain whose public keys verify session tokens.
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: str = ""
    CLERK_SECRET_KEY: Optional[str] = None

    # File Storage (Cloudflare R2 — FREE 10GB tier)
    R2_ACCOUNT_ID: Optional[str] = None
    R2_ACCESS_KEY_ID: Optional[str] = None
    R2_SECRET_ACCESS_KEY: Optional[str] = None
    R2_BUCKET_NAME: str = "griefbridge-uploads"

    # Without R2, originals are kept on this machine's disk (apps/api/uploads) so photos and
    # recordings can still be viewed and played. Fine for local use; on a hosted server the disk is
    # usually wiped on every deploy, so use R2 there (or set LOCAL_STORAGE_ENABLED=false).
    LOCAL_STORAGE_ENABLED: bool = True
    LOCAL_STORAGE_DIR: str = "uploads"
    # The address the browser uses to reach this API, for links to locally stored files.
    API_PUBLIC_URL: str = "http://localhost:8000"
    # Signs the file links. If empty, a new one is made each time the API starts, which only means
    # links from before a restart stop working (the pages ask for fresh ones).
    FILE_LINK_SECRET: str = ""

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"

    # Upload limits
    MAX_FILE_SIZE_MB: int = 50

    # Fair use: how much one person can ask of the AI services (see app/services/usage_service.py).
    # The limits protect the free-tier quotas for everyone. Set USAGE_LIMITS_ENABLED=false to
    # switch them off, or USAGE_LIMIT_MULTIPLIER (for example 2 or 0.5) to scale them all.
    USAGE_LIMITS_ENABLED: bool = True
    USAGE_LIMIT_MULTIPLIER: float = 1.0

    class Config:
        env_file = ".env"
        case_sensitive = True
        # The shared .env.example also holds web-only variables; ignore the ones the API doesn't use.
        extra = "ignore"


settings = Settings()

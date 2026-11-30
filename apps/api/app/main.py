"""
GriefBridge FastAPI Backend
---------------------------
AI grief companion and estate intelligence platform.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.database import init_db
from app.routers import account, conversations, dashboard, drafts, estate, health, notifications, profile, usage, vault


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database on startup."""
    try:
        await init_db()
        print("✅ Database initialized")
    except Exception as e:
        print(f"⚠️  Database initialization skipped: {e}")
    yield
    print("🕯️  GriefBridge API shutting down gracefully")


app = FastAPI(
    title="GriefBridge API",
    description="AI grief companion and estate intelligence platform",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(health.router)
app.include_router(estate.router)
app.include_router(drafts.router)
app.include_router(vault.router)
app.include_router(profile.router)
app.include_router(notifications.router)
app.include_router(dashboard.router)
app.include_router(account.router)
app.include_router(conversations.router)
app.include_router(usage.router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG,
    )

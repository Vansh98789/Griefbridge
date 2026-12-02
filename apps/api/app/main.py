"""
GriefBridge FastAPI Backend
---------------------------
AI grief companion and estate intelligence platform.
"""

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.database import init_db
from app.routers import account, conversations, dashboard, drafts, estate, files, health, notifications, profile, usage, vault


logger = logging.getLogger("griefbridge")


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

# Unexpected errors: answer with a plain 500 from inside the CORS layer (added before it, so it
# runs inside it). Otherwise the browser gets a 500 with no CORS headers and can only report
# "Failed to fetch", hiding the real problem. The full error goes to the server log.
@app.middleware("http")
async def catch_unexpected_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "Something went wrong on our side. Please try again in a moment."},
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
app.include_router(files.router)
app.include_router(usage.router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG,
    )

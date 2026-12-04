from fastapi import APIRouter
from datetime import datetime

router = APIRouter(tags=["health"])

@router.api_route("/health", methods=["GET", "HEAD"])
async def health_check():
    return {
        "status": "healthy",
        "service": "GriefBridge API",
        "timestamp": datetime.utcnow().isoformat(),
        "version": "1.0.0",
    }


@router.get("/")
async def root():
    return {
        "name": "GriefBridge API",
        "description": "AI grief companion and estate intelligence platform",
        "version": "1.0.0",
        "docs": "/docs",
    }

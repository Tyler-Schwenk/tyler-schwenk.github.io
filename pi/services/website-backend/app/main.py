"""
Website Backend API - Main application entry point.

Backend API providing the site's own page view analytics, forum (Public Square), photo gallery, and recipe box
(The Kitchen) services, plus the relay that lets the admin page remote
control the display kiosk, the kiln logger's readings and firings with
Jude's notes and photos on them, the entrance song on the big speakers,
who's home, the house fly kill count, each house machine's storage and
memory for the monitor page, Tyler's dental records (private, shared by link), the opium den's music library, and the live dj stream with its recorded sets, room chat
the emails and push notifications telling people it's live, and the accounts and moderation the den's app needs.
"""

import asyncio
from contextlib import asynccontextmanager, suppress
from datetime import UTC, datetime

from app import dj_stream, music_downloads
from app.config import settings
from app.database import init_db
from app.mallard import watcher as mallard_watcher
from app.rate_limit import limiter
from app.routers import (
    analytics,
    auth,
    bluetooth,
    den_members,
    den_push,
    dental,
    display_control,
    dj,
    dj_alerts,
    dj_chat,
    dj_guests,
    dj_moderation,
    dj_room,
    entrance,
    fly_kills,
    gallery,
    kiln,
    kiln_journal,
    library,
    mallard,
    monitor,
    music,
    music_members,
    pac_tyler,
    presence,
    public_square,
    recipes,
    rsvp,
    videos,
)
from app.routers import (
    music_downloads as music_downloads_router,
)
from app.schemas import HealthCheck
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan manager.

    Initializes the database and starts the dj stream and mallard count watchers and the music downloader on startup,
    and stops them on shutdown (which finishes any set the dj watcher's recording).
    """
    init_db()
    watcher_tasks = [
        asyncio.create_task(dj_stream.watcher.run()),
        asyncio.create_task(mallard_watcher.run()),
        asyncio.create_task(music_downloads.worker.run()),
    ]
    yield
    for task in watcher_tasks:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


# Create FastAPI application
app = FastAPI(
    title=settings.API_TITLE,
    version=settings.API_VERSION,
    description=settings.API_DESCRIPTION,
    lifespan=lifespan
)

# Add rate limiter state to app
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    allow_headers=["*"],
)


# Health check endpoint
@app.get("/health", response_model=HealthCheck, tags=["System"])
async def health_check():
    """
    Health check endpoint for monitoring.
    
    Returns:
        HealthCheck: System status and version information
    """
    return HealthCheck(
        status="healthy",
        version=settings.API_VERSION,
        timestamp=datetime.now(UTC)
    )


# Root endpoint
@app.get("/", tags=["System"])
async def root():
    """
    Root endpoint with API information.
    
    Returns:
        dict: API name and version
    """
    return {
        "name": settings.API_TITLE,
        "version": settings.API_VERSION,
        "docs": "/docs",
        "health": "/health"
    }


# Include routers
app.include_router(auth.router)
app.include_router(analytics.router)
app.include_router(gallery.router)
app.include_router(videos.router)
app.include_router(pac_tyler.router)
app.include_router(rsvp.router)
app.include_router(public_square.router)
app.include_router(recipes.router)
app.include_router(mallard.router)
app.include_router(display_control.router)
app.include_router(kiln.router)
app.include_router(kiln_journal.router)
app.include_router(entrance.router)
app.include_router(bluetooth.router)
app.include_router(presence.router)
app.include_router(fly_kills.router)
app.include_router(dj.router)
app.include_router(dj_chat.router)
app.include_router(dj_room.router)
app.include_router(dj_alerts.router)
app.include_router(dj_guests.router)
app.include_router(dj_moderation.router)
app.include_router(den_members.router)
app.include_router(den_push.router)
app.include_router(monitor.router)
app.include_router(dental.router)
app.include_router(library.router)
app.include_router(music.router)
app.include_router(music_downloads_router.router)
app.include_router(music_members.router)

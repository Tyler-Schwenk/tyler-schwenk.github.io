"""
Shared test setup.

Settings are read once when `app.config` is imported, so the env vars and temp
directories get set up at the top of this file, before anything imports `app`.
Every test gets a fresh set of tables and a fresh rate limit budget.
"""

import asyncio
import os
import tempfile
from pathlib import Path

TEST_ADMIN_EMAIL = "admin@example.com"
# fastapi answered a missing bearer token with 403 until 0.122, then 401, so accept both
NO_BEARER_TOKEN_STATUSES = (401, 403)
TEST_ADMIN_PASSWORD = "correct-horse-battery"

_TEST_ROOT = Path(tempfile.mkdtemp(prefix="website-backend-tests-"))

os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{_TEST_ROOT / 'test.db'}",
        "JWT_SECRET": "test-jwt-secret",
        "IP_HASH_SALT": "test-ip-salt",
        "KIOSK_TOKEN": "test-kiosk-token",
        "KILN_TOKEN": "test-kiln-token",
        "PRESENCE_TOKEN": "test-presence-token",
        "MONITOR_TOKEN": "test-monitor-token",
        "PHOTOS_DIR": str(_TEST_ROOT / "photos"),
        "VIDEOS_DIR": str(_TEST_ROOT / "videos"),
        "RECIPE_PHOTOS_DIR": str(_TEST_ROOT / "recipe_photos"),
        "KILN_PHOTOS_DIR": str(_TEST_ROOT / "kiln_photos"),
        "ENTRANCE_DIR": str(_TEST_ROOT / "entrance"),
        "DJ_SETS_DIR": str(_TEST_ROOT / "dj_sets"),
        "DENTAL_DIR": str(_TEST_ROOT / "dental"),
        "MUSIC_DIR": str(_TEST_ROOT / "music"),
        "PAC_TYLER_DATA_DIR": str(_TEST_ROOT / "pac-tyler"),
    }
)

import bcrypt  # noqa: E402
import pytest  # noqa: E402
from app import dj_stream, mallard, music_downloads  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.migrations import schema_version  # noqa: E402
from app.models import User  # noqa: E402
from app.rate_limit import limiter  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


async def _idle_watcher() -> None:
    """Stands in for the background watchers, which would poll icecast and the mallard api. Waits until cancelled."""
    await asyncio.Event().wait()


@pytest.fixture(autouse=True)
def fresh_state(monkeypatch):
    """Gives each test empty tables, a full rate limit budget and no icecast or mallard polling."""
    monkeypatch.setattr(dj_stream.watcher, "run", _idle_watcher)
    monkeypatch.setattr(mallard.watcher, "run", _idle_watcher)
    monkeypatch.setattr(music_downloads.worker, "run", _idle_watcher)
    Base.metadata.drop_all(bind=engine)
    schema_version.drop(engine, checkfirst=True)
    limiter.reset()
    yield


@pytest.fixture
def client():
    """A test client with the app's lifespan running (creates the tables)."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def admin_headers(client):
    """Creates the admin account, logs in, and returns the Authorization header."""
    db = SessionLocal()
    try:
        hashed = bcrypt.hashpw(TEST_ADMIN_PASSWORD.encode(), bcrypt.gensalt()).decode()
        db.add(User(email=TEST_ADMIN_EMAIL, hashed_password=hashed, is_active=True, is_superuser=True))
        db.commit()
    finally:
        db.close()
    response = client.post("/auth/login", data={"username": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}

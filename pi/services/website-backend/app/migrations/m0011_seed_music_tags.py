"""Puts the first tags in the music library, so there's something to tag with. Add and delete them on the site."""

from app.migrations.helpers import table_exists
from sqlalchemy import text
from sqlalchemy.engine import Connection

SEED_TAGS = [
    ("activity", "biking"),
    ("activity", "workout"),
    ("listening", "background"),
    ("listening", "active listening"),
    ("other", "dj"),
]


def upgrade(conn: Connection) -> None:
    if not table_exists(conn, "music_tags"):
        return
    for kind, name in SEED_TAGS:
        conn.execute(text("INSERT OR IGNORE INTO music_tags (kind, name) VALUES (:kind, :name)"), {"kind": kind, "name": name})

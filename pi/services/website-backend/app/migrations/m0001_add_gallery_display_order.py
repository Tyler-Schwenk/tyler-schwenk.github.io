"""Adds galleries.display_order and seeds the site's original gallery ordering."""

from app.migrations.helpers import add_column_if_missing
from sqlalchemy import text
from sqlalchemy.engine import Connection

# the original ordering from the site before the dynamic rewrite. display_order is
# descending: higher value = shown first. trips and people are separate frontend sections
# so they share one number space (the frontend filters by slug after sorting)
INITIAL_DISPLAY_ORDER = {
    # trips (shown first to last)
    "instinct": 150,
    "jordan": 140,
    "epc": 130,
    "durango": 120,
    "celciliawedding": 110,
    "elcap": 100,
    "halfdome": 90,
    "enchantments": 80,
    # people (shown first to last)
    "friends": 70,
    "college": 60,
    "palestinepals": 50,
    "family": 40,
    "bikenite": 30,
}


def upgrade(conn: Connection) -> None:
    """
    Adds the column and, only when it wasn't there, seeds the starting order. When the
    column already exists (a fresh database, or one that ran the old script) the order is
    left alone, since it's been edited since.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    added = add_column_if_missing(conn, "galleries", "display_order", "INTEGER NOT NULL DEFAULT 0")
    if not added:
        return
    for slug, order in INITIAL_DISPLAY_ORDER.items():
        conn.execute(text("UPDATE galleries SET display_order = :order WHERE slug = :slug"), {"order": order, "slug": slug})

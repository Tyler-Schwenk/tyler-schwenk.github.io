"""
Drops dj_guests.tailscale_invite_url: every guest dj gets the same reusable fart-pi
invite now, from DJ_GUEST_TAILSCALE_INVITE_URL in the backend's .env.
"""

from app.migrations.helpers import drop_column_if_present, table_exists
from sqlalchemy.engine import Connection

TABLE = "dj_guests"
DROPPED_COLUMN = "tailscale_invite_url"


def upgrade(conn: Connection) -> None:
    """
    Drops the per-guest invite column if it's there. Does nothing without a dj_guests
    table: create_all makes it whole.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    if table_exists(conn, TABLE):
        drop_column_if_present(conn, TABLE, DROPPED_COLUMN)

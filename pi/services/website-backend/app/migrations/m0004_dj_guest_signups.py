"""
Adds what guest dj sign-ups and profiles need to dj_guests: their email, links, signup
note, stream password, tailscale invite, and when they were approved.

Everyone already in the table was made by hand before sign-ups existed, so they count as
approved from when they were made. Their stream password stays empty: it lived in
dj-stream's .env until now, and gets copied in with scripts/create_dj_guest.py
--stream-password (pi/docs/services/dj-stream.md).
"""

from app.migrations.helpers import add_column_if_missing, table_exists
from sqlalchemy import text
from sqlalchemy.engine import Connection

TABLE = "dj_guests"
# lengths match the model's columns (app/models/dj.py)
ADDED_COLUMNS = {
    "email": "VARCHAR(254)",
    "links": "JSON",
    "signup_note": "TEXT",
    "stream_password": "VARCHAR(128)",
    "tailscale_invite_url": "VARCHAR(500)",
}


def upgrade(conn: Connection) -> None:
    """
    Adds each column that isn't there yet, and marks the existing guests approved when
    approved_at is new. Does nothing without a dj_guests table: create_all makes it whole.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    if not table_exists(conn, TABLE):
        return
    for column, sql_type in ADDED_COLUMNS.items():
        add_column_if_missing(conn, TABLE, column, sql_type)
    if add_column_if_missing(conn, TABLE, "approved_at", "DATETIME"):
        conn.execute(text(f"UPDATE {TABLE} SET approved_at = created_at"))

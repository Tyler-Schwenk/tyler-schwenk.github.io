"""Drops the confirmation columns from dj_alert_subscribers (live alerts no longer ask people to confirm)."""

from app.migrations.helpers import drop_column_if_present
from sqlalchemy.engine import Connection

TABLE = "dj_alert_subscribers"
# confirm_sent_at was NOT NULL, so new signups failed until it was gone
DROPPED_COLUMNS = ("confirm_sent_at", "confirmed_at")


def upgrade(conn: Connection) -> None:
    """
    Drops each confirmation column that's still there. Everyone already on the list stays
    on it, confirmed or not.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    for column in DROPPED_COLUMNS:
        drop_column_if_present(conn, TABLE, column)

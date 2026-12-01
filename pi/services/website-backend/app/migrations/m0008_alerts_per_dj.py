"""
Adds dj_alert_subscribers.all_djs, so someone can sign up for only some djs (their
follows, in the new dj_alert_follows table, which create_all makes). Everyone already
signed up asked for every live set, so they stay on for all.
"""

from app.migrations.helpers import add_column_if_missing, table_exists
from sqlalchemy.engine import Connection

TABLE = "dj_alert_subscribers"
ADDED_COLUMN = "all_djs"
ADDED_COLUMN_TYPE = "BOOLEAN NOT NULL DEFAULT 1"


def upgrade(conn: Connection) -> None:
    """
    Adds the column if it isn't there yet. Does nothing without the table: create_all
    makes it whole.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    if table_exists(conn, TABLE):
        add_column_if_missing(conn, TABLE, ADDED_COLUMN, ADDED_COLUMN_TYPE)

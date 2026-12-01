"""Adds dj_sets.is_private, so a guest dj can hide one of their sets from everyone else."""

from app.migrations.helpers import add_column_if_missing, table_exists
from sqlalchemy.engine import Connection

TABLE = "dj_sets"
ADDED_COLUMN = "is_private"
# every set that's already there stays public
ADDED_COLUMN_TYPE = "BOOLEAN NOT NULL DEFAULT 0"


def upgrade(conn: Connection) -> None:
    """
    Adds the column if it isn't there yet. Does nothing without a dj_sets table:
    create_all makes it whole.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    if table_exists(conn, TABLE):
        add_column_if_missing(conn, TABLE, ADDED_COLUMN, ADDED_COLUMN_TYPE)

"""
Adds dj_guests.user_id, linking a dj profile to the admin account, so Tyler is a dj like
everyone else: his admin login opens his booth, and /live counts as his mount.
"""

from app.migrations.helpers import add_column_if_missing, table_exists
from sqlalchemy import text
from sqlalchemy.engine import Connection

TABLE = "dj_guests"
ADDED_COLUMN = "user_id"
ADDED_COLUMN_TYPE = "INTEGER REFERENCES users (id)"
# one dj profile per admin account. sqlite can't add a unique column, so it's an index
UNIQUE_INDEX = "ix_dj_guests_user_id"


def upgrade(conn: Connection) -> None:
    """
    Adds the column (null for every existing dj) and its unique index, unless they're
    there. Does nothing without a dj_guests table: create_all makes it whole.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    if not table_exists(conn, TABLE):
        return
    add_column_if_missing(conn, TABLE, ADDED_COLUMN, ADDED_COLUMN_TYPE)
    conn.execute(text(f"CREATE UNIQUE INDEX IF NOT EXISTS {UNIQUE_INDEX} ON {TABLE} ({ADDED_COLUMN})"))

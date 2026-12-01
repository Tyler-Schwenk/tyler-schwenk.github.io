"""
Adds a room column to dj_sets, dj_chat_messages and dj_room_visits, now that several djs
can be on air at once, each in their own live room. Everything from before has no room
(null), which means the one room there used to be.
"""

from app.migrations.helpers import add_column_if_missing, table_exists
from sqlalchemy.engine import Connection

ROOM_TABLES = ("dj_sets", "dj_chat_messages", "dj_room_visits")
ADDED_COLUMN = "room"
ADDED_COLUMN_TYPE = "VARCHAR(50)"


def upgrade(conn: Connection) -> None:
    """
    Adds the column to each table that hasn't got it. A table that isn't there yet is
    left to create_all, which makes it whole.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    for table in ROOM_TABLES:
        if table_exists(conn, table):
            add_column_if_missing(conn, table, ADDED_COLUMN, ADDED_COLUMN_TYPE)

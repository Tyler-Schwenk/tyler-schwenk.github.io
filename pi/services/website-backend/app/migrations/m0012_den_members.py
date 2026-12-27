"""
Links djs to their den member account, and keeps who sent each chat message and made
each room visit, by hashed owner key, so they can be reported, blocked, banned and
deleted. Both are null for everything from before.
"""

from app.migrations.helpers import add_column_if_missing, table_exists
from sqlalchemy import text
from sqlalchemy.engine import Connection

MEMBER_COLUMN_TYPE = "INTEGER REFERENCES den_members (id)"
# one dj account per member. sqlite can't add a unique column, so it's an index
MEMBER_INDEX = "ix_dj_guests_member_id"
AUTHOR_TABLES = ("dj_chat_messages", "dj_room_visits")
AUTHOR_COLUMN = "author_key_hash"


def upgrade(conn: Connection) -> None:
    if table_exists(conn, "dj_guests"):
        add_column_if_missing(conn, "dj_guests", "member_id", MEMBER_COLUMN_TYPE)
        conn.execute(text(f"CREATE UNIQUE INDEX IF NOT EXISTS {MEMBER_INDEX} ON dj_guests (member_id)"))
    for table in AUTHOR_TABLES:
        if table_exists(conn, table):
            add_column_if_missing(conn, table, AUTHOR_COLUMN, "VARCHAR(64)")
            conn.execute(text(f"CREATE INDEX IF NOT EXISTS ix_{table}_{AUTHOR_COLUMN} ON {table} ({AUTHOR_COLUMN})"))

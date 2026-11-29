"""Adds name and description to kiln_firings, so Jude can name and describe a firing."""

from app.migrations.helpers import add_column_if_missing
from sqlalchemy.engine import Connection

TABLE = "kiln_firings"
# the name length matches MAX_KILN_FIRING_NAME_LENGTH in app/schemas/kiln.py
ADDED_COLUMNS = {"name": "VARCHAR(100)", "description": "TEXT"}


def upgrade(conn: Connection) -> None:
    """
    Adds each column that isn't there yet.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    for column, sql_type in ADDED_COLUMNS.items():
        add_column_if_missing(conn, TABLE, column, sql_type)

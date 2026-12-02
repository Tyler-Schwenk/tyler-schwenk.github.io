"""
Adds what the booth's setup checklist needs to dj_guests: the steps they've ticked off by
hand, and when icecast first let their butt in.
"""

from app.migrations.helpers import add_column_if_missing, table_exists
from sqlalchemy.engine import Connection

TABLE = "dj_guests"
# types match the model's columns (app/models/dj.py)
ADDED_COLUMNS = {"setup_done": "JSON", "first_connected_at": "DATETIME"}


def upgrade(conn: Connection) -> None:
    """
    Adds each column that isn't there yet. Does nothing without a dj_guests table:
    create_all makes it whole.

    Args:
        conn: Open connection, inside the migration's transaction.
    """
    if not table_exists(conn, TABLE):
        return
    for column, sql_type in ADDED_COLUMNS.items():
        add_column_if_missing(conn, TABLE, column, sql_type)

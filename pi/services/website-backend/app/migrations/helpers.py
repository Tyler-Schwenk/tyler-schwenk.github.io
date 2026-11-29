"""Small checks and changes shared by migrations, so each one can skip work that's already done."""

from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection


def table_exists(conn: Connection, table: str) -> bool:
    """
    Says whether a table exists.

    Args:
        conn: Open connection.
        table: Table name.

    Returns:
        True if the table is there.
    """
    return inspect(conn).has_table(table)


def column_exists(conn: Connection, table: str, column: str) -> bool:
    """
    Says whether a table has a column.

    Args:
        conn: Open connection.
        table: Table name.
        column: Column name.

    Returns:
        True if the table exists and has the column.
    """
    if not table_exists(conn, table):
        return False
    return any(found["name"] == column for found in inspect(conn).get_columns(table))


def add_column_if_missing(conn: Connection, table: str, column: str, sql_type: str) -> bool:
    """
    Adds a column unless the table already has it.

    Args:
        conn: Open connection.
        table: Table name.
        column: Column to add.
        sql_type: Column definition after the name, like "INTEGER NOT NULL DEFAULT 0".

    Returns:
        True if the column was added, False if it was already there.
    """
    if column_exists(conn, table, column):
        return False
    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {sql_type}"))
    return True


def drop_column_if_present(conn: Connection, table: str, column: str) -> bool:
    """
    Drops a column if the table still has it.

    Args:
        conn: Open connection.
        table: Table name.
        column: Column to drop.

    Returns:
        True if the column was dropped, False if it was already gone.
    """
    if not column_exists(conn, table, column):
        return False
    conn.execute(text(f"ALTER TABLE {table} DROP COLUMN {column}"))
    return True

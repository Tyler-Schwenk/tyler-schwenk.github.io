#!/usr/bin/env python3
"""Migration: add name and description columns to kiln_firings.

Jude can name and describe a firing from the kiln page. init_db() won't add columns to a
table that already exists, so this does. Until it's run, every kiln endpoint that reads
firings fails.

Safe to run multiple times: it skips any column that's already there.

Run from inside the container:
    docker exec -it website-backend-api python scripts/migrate_add_kiln_firing_name.py
"""

import sqlite3
import sys
from pathlib import Path

DB_PATH = Path("/app/data/website_backend.db")
TABLE = "kiln_firings"
# matches MAX_KILN_FIRING_NAME_LENGTH in app/schemas.py
ADDED_COLUMNS = {"name": "VARCHAR(100)", "description": "TEXT"}


def column_exists(cursor: sqlite3.Cursor, table: str, column: str) -> bool:
    """says whether a table has a column, from PRAGMA table_info."""
    cursor.execute(f"PRAGMA table_info({table})")
    return any(row[1] == column for row in cursor.fetchall())


def run_migration() -> None:
    """adds each column that isn't there yet."""
    if not DB_PATH.exists():
        print(f"ERROR: database not found at {DB_PATH} -- run this inside the website-backend-api container")
        sys.exit(1)

    conn = sqlite3.connect(DB_PATH)
    try:
        cursor = conn.cursor()
        for column, sql_type in ADDED_COLUMNS.items():
            if column_exists(cursor, TABLE, column):
                print(f"{TABLE}.{column} already there, skipping")
                continue
            cursor.execute(f"ALTER TABLE {TABLE} ADD COLUMN {column} {sql_type}")
            print(f"added {TABLE}.{column}")
        conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    run_migration()

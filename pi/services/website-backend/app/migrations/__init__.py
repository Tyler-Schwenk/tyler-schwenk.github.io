"""
Versioned schema migrations.

`create_all()` only creates missing tables, so changing a column on a table that already
exists needs a migration. Each one is a module in this package named `mNNNN_<name>.py`
with an `upgrade(conn)` function. `run_migrations` applies the ones that haven't run yet,
in number order, and records each in the `schema_version` table.

To change a column: change the model, then add the next numbered migration that makes
the same change on existing databases. A fresh database already has the new shape from
`create_all()`, so every migration has to check whether its change is already there and
do nothing if so.
"""

import importlib
import logging
import pkgutil
import re
from collections.abc import Callable
from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, Engine, Integer, MetaData, String, Table, insert, select
from sqlalchemy.engine import Connection

logger = logging.getLogger(__name__)

MIGRATION_MODULE_PATTERN = re.compile(r"^m(\d{4})_\w+$")

_version_metadata = MetaData()
schema_version = Table(
    "schema_version",
    _version_metadata,
    Column("version", Integer, primary_key=True, autoincrement=False),
    Column("name", String(200), nullable=False),
    Column("applied_at", DateTime, nullable=False),
)


def discover_migrations() -> list[tuple[int, str, Callable[[Connection], None]]]:
    """
    Finds every migration module in this package.

    Returns:
        list of (version, module name, upgrade function), sorted by version.

    Raises:
        ValueError: If two modules share a version number, or a module has no
            `upgrade` function.
    """
    found: dict[int, tuple[str, Callable[[Connection], None]]] = {}
    for module_info in pkgutil.iter_modules(__path__):
        match = MIGRATION_MODULE_PATTERN.match(module_info.name)
        if not match:
            continue
        version = int(match.group(1))
        if version in found:
            raise ValueError(
                f"migrations {found[version][0]} and {module_info.name} share version {version} -- renumber one of them"
            )
        module = importlib.import_module(f"{__name__}.{module_info.name}")
        if not callable(getattr(module, "upgrade", None)):
            raise ValueError(f"migration {module_info.name} has no upgrade(conn) function -- add one")
        found[version] = (module_info.name, module.upgrade)
    return [(version, name, upgrade) for version, (name, upgrade) in sorted(found.items())]


def run_migrations(engine: Engine) -> list[str]:
    """
    Applies every migration that hasn't run yet, in order.

    Each migration runs in its own transaction together with its `schema_version` row. A
    failure stops the run (later ones may depend on it) and re-raises, leaving earlier
    migrations recorded. SQLite can commit DDL early, so migrations are written to be
    safe to run again if one dies halfway.

    Args:
        engine: The database to migrate.

    Returns:
        The names of the migrations applied this run (empty when up to date).

    Side effects:
        Creates the `schema_version` table if missing and changes the schema.
    """
    _version_metadata.create_all(engine)
    with engine.connect() as conn:
        applied_versions = set(conn.execute(select(schema_version.c.version)).scalars())

    applied_names = []
    for version, name, upgrade in discover_migrations():
        if version in applied_versions:
            continue
        logger.info(f"migrations: applying {name}")
        with engine.begin() as conn:
            upgrade(conn)
            conn.execute(insert(schema_version).values(version=version, name=name, applied_at=datetime.now(UTC).replace(tzinfo=None)))
        applied_names.append(name)
    return applied_names

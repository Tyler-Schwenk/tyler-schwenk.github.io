"""
Migration runner tests: a fresh database, a database built with the old columns, and
running the whole thing twice.
"""

from app.migrations import discover_migrations, run_migrations, schema_version
from app.migrations.helpers import column_exists
from sqlalchemy import create_engine, select, text

EXPECTED_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]


def versions_applied(engine) -> list[int]:
    """Reads the version numbers recorded in schema_version, in order."""
    with engine.connect() as conn:
        return sorted(conn.execute(select(schema_version.c.version)).scalars())


def make_old_database(tmp_path):
    """Builds a database shaped like production was before the migrations."""
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE galleries (id INTEGER PRIMARY KEY, slug VARCHAR(200), name VARCHAR(200))"))
        conn.execute(text("INSERT INTO galleries (slug, name) VALUES ('instinct', 'Instinct'), ('unknown', 'Other')"))
        conn.execute(text("CREATE TABLE kiln_firings (id INTEGER PRIMARY KEY)"))
        conn.execute(
            text(
                "CREATE TABLE dj_alert_subscribers (id INTEGER PRIMARY KEY, email VARCHAR(255), "
                "confirm_sent_at DATETIME NOT NULL, confirmed_at DATETIME)"
            )
        )
        conn.execute(text("INSERT INTO dj_alert_subscribers (email, confirm_sent_at) VALUES ('a@example.com', '2026-01-01')"))
        conn.execute(
            text(
                "CREATE TABLE dj_guests (id INTEGER PRIMARY KEY, username VARCHAR(50), mount VARCHAR(50), "
                "is_active BOOLEAN, created_at DATETIME)"
            )
        )
        conn.execute(
            text("INSERT INTO dj_guests (username, mount, is_active, created_at) VALUES ('tommy', 'tracepoint', 1, '2026-02-01')")
        )
        conn.execute(text("CREATE TABLE dj_sets (id INTEGER PRIMARY KEY, started_at DATETIME, file_path VARCHAR(500))"))
        conn.execute(text("INSERT INTO dj_sets (started_at, file_path) VALUES ('2026-02-02', 'a.mp3')"))
    return engine


def test_migrations_are_numbered_without_gaps():
    assert [version for version, _, _ in discover_migrations()] == EXPECTED_VERSIONS


def test_fresh_database_is_a_no_op_and_runs_twice(client):
    from app.database import engine

    # the app's lifespan already ran init_db, which ran the migrations
    assert versions_applied(engine) == EXPECTED_VERSIONS
    assert run_migrations(engine) == []
    assert versions_applied(engine) == EXPECTED_VERSIONS


def test_old_database_gets_upgraded(tmp_path):
    engine = make_old_database(tmp_path)

    applied = run_migrations(engine)

    assert len(applied) == len(EXPECTED_VERSIONS)
    with engine.connect() as conn:
        assert column_exists(conn, "galleries", "display_order")
        assert column_exists(conn, "kiln_firings", "name")
        assert column_exists(conn, "kiln_firings", "description")
        assert not column_exists(conn, "dj_alert_subscribers", "confirm_sent_at")
        assert not column_exists(conn, "dj_alert_subscribers", "confirmed_at")
        orders = dict(conn.execute(text("SELECT slug, display_order FROM galleries")).all())
        subscribers = conn.execute(text("SELECT email FROM dj_alert_subscribers")).scalars().all()
        assert column_exists(conn, "dj_guests", "stream_password")
        assert column_exists(conn, "dj_guests", "user_id")
        assert column_exists(conn, "dj_guests", "setup_done")
        assert column_exists(conn, "dj_guests", "first_connected_at")
        assert column_exists(conn, "dj_alert_subscribers", "all_djs")
        assert column_exists(conn, "dj_sets", "room")
        assert column_exists(conn, "dj_guests", "member_id")
        approved = conn.execute(text("SELECT approved_at FROM dj_guests WHERE username = 'tommy'")).scalar()
        set_privacy = conn.execute(text("SELECT is_private FROM dj_sets")).scalars().all()
    assert orders == {"instinct": 150, "unknown": 0}
    assert subscribers == ["a@example.com"]
    # guests made before sign-ups count as approved from when they were made
    assert str(approved).startswith("2026-02-01")
    # sets from before private ones existed stay public
    assert set_privacy == [0]


def test_old_database_upgrade_twice_changes_nothing(tmp_path):
    engine = make_old_database(tmp_path)
    run_migrations(engine)
    with engine.begin() as conn:
        conn.execute(text("UPDATE galleries SET display_order = 7 WHERE slug = 'instinct'"))

    assert run_migrations(engine) == []

    with engine.connect() as conn:
        assert conn.execute(text("SELECT display_order FROM galleries WHERE slug = 'instinct'")).scalar() == 7


def test_database_that_already_ran_the_old_scripts_keeps_its_order(tmp_path):
    engine = make_old_database(tmp_path)
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE galleries ADD COLUMN display_order INTEGER NOT NULL DEFAULT 0"))
        conn.execute(text("UPDATE galleries SET display_order = 999 WHERE slug = 'instinct'"))

    run_migrations(engine)

    with engine.connect() as conn:
        assert conn.execute(text("SELECT display_order FROM galleries WHERE slug = 'instinct'")).scalar() == 999

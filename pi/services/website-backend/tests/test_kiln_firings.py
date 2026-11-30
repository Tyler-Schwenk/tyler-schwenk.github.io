"""Tests for moving a firing's start and finish through PATCH /kiln/firings/{id}."""

from datetime import datetime, timedelta

import pytest
from app.database import SessionLocal
from app.kiln_firings import utc_now_naive
from app.models import KilnFiring, KilnReading

from tests.conftest import NO_BEARER_TOKEN_STATUSES

BOOT_ID = "00000000-0000-0000-0000-000000000000"
READING_INTERVAL = timedelta(hours=1)
# a finished firing: warm-up from 9 am, peak at 1 pm, done by 4 pm
FIRING_START = datetime(2026, 11, 1, 9, 0)
FIRING_TEMPS_C = [70.0, 80.0, 300.0, 700.0, 1200.0, 900.0, 500.0, 200.0]
FIRING_END = FIRING_START + READING_INTERVAL * (len(FIRING_TEMPS_C) - 1)
PEAK_AT = FIRING_START + READING_INTERVAL * FIRING_TEMPS_C.index(max(FIRING_TEMPS_C))
# a later firing, so finishes can't be moved into it
NEXT_FIRING_START = datetime(2026, 11, 5, 9, 0)


def _iso(moment: datetime) -> str:
    """Formats a naive UTC time the way the page sends it."""
    return moment.isoformat() + "Z"


def _add_reading(db, seq: int, recorded_at: datetime, temp_c: float) -> None:
    """Stores one reading."""
    db.add(KilnReading(boot_id=BOOT_ID, seq=seq, recorded_at=recorded_at, thermocouple_c=temp_c, cold_junction_c=20.0, fault_status=0))


@pytest.fixture
def firing_id(client):
    """Stores a finished firing with hourly readings, plus a later one, and returns the first's id."""
    db = SessionLocal()
    try:
        for seq, temp_c in enumerate(FIRING_TEMPS_C):
            _add_reading(db, seq, FIRING_START + READING_INTERVAL * seq, temp_c)
        _add_reading(db, len(FIRING_TEMPS_C), NEXT_FIRING_START, 100.0)
        firing = KilnFiring(started_at=FIRING_START, ended_at=FIRING_END, last_reading_at=FIRING_END, peak_c=max(FIRING_TEMPS_C), peak_at=PEAK_AT)
        db.add(firing)
        db.add(KilnFiring(started_at=NEXT_FIRING_START, last_reading_at=NEXT_FIRING_START, peak_c=100.0, peak_at=NEXT_FIRING_START))
        db.commit()
        return firing.id
    finally:
        db.close()


def test_trimming_the_start_moves_it_and_keeps_the_peak(client, admin_headers, firing_id):
    new_start = FIRING_START + READING_INTERVAL * 2
    response = client.patch(f"/kiln/firings/{firing_id}", json={"started_at": _iso(new_start)}, headers=admin_headers)
    assert response.status_code == 200, response.text
    assert response.json()["started_at"].startswith(new_start.isoformat())
    assert response.json()["peak_at"].startswith(PEAK_AT.isoformat())
    curve = client.get(f"/kiln/firings/{firing_id}/curve").json()
    assert curve["points"][0]["thermocouple_c"] == FIRING_TEMPS_C[2]


def test_trimming_past_the_peak_redoes_it(client, admin_headers, firing_id):
    new_start = PEAK_AT + READING_INTERVAL
    response = client.patch(f"/kiln/firings/{firing_id}", json={"started_at": _iso(new_start)}, headers=admin_headers)
    assert response.status_code == 200, response.text
    assert response.json()["peak_c"] == FIRING_TEMPS_C[5]


def test_moving_the_finish_earlier_redoes_the_last_reading(client, admin_headers, firing_id):
    new_end = FIRING_END - READING_INTERVAL / 2
    response = client.patch(f"/kiln/firings/{firing_id}", json={"ended_at": _iso(new_end)}, headers=admin_headers)
    assert response.status_code == 200, response.text
    assert response.json()["ended_at"].startswith(new_end.isoformat())
    assert response.json()["last_reading_at"].startswith((FIRING_END - READING_INTERVAL).isoformat())


@pytest.mark.parametrize(
    "changes",
    [
        {"started_at": _iso(FIRING_END + READING_INTERVAL)},
        {"ended_at": _iso(NEXT_FIRING_START)},
        {"started_at": _iso(FIRING_START + timedelta(minutes=10)), "ended_at": _iso(FIRING_START + timedelta(minutes=20))},
        {"started_at": None},
    ],
    ids=["start after finish", "into the next firing", "no readings in range", "null"],
)
def test_bad_times_are_rejected_and_nothing_changes(client, admin_headers, firing_id, changes):
    response = client.patch(f"/kiln/firings/{firing_id}", json=changes, headers=admin_headers)
    assert response.status_code == 422, response.text
    firing = client.get("/kiln/firings").json()[-1]
    assert firing["started_at"].startswith(FIRING_START.isoformat())


def test_a_firing_in_progress_has_no_finish_to_move(client, admin_headers):
    now = utc_now_naive()
    db = SessionLocal()
    try:
        firing = KilnFiring(started_at=now - READING_INTERVAL, last_reading_at=now, peak_c=500.0, peak_at=now)
        db.add(firing)
        db.commit()
        in_progress_id = firing.id
    finally:
        db.close()
    response = client.patch(f"/kiln/firings/{in_progress_id}", json={"ended_at": _iso(now)}, headers=admin_headers)
    assert response.status_code == 409, response.text


def test_moving_times_needs_a_login(client, firing_id):
    response = client.patch(f"/kiln/firings/{firing_id}", json={"started_at": _iso(FIRING_START)})
    assert response.status_code in NO_BEARER_TOKEN_STATUSES, response.text

"""Page view beacon and the admin's analytics summary."""

from datetime import datetime, timedelta

from app.analytics import clean_path, range_start, referrer_host
from app.database import SessionLocal
from app.models import PageView

from tests.conftest import NO_BEARER_TOKEN_STATUSES

BROWSER_UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130"}
PHONE_UA = {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile/15E148"}
STRANGER = "stranger-0000-0000"
FRIEND = "friend-00000-0000"
TYLER_PHONE = "tyler-phone-0000"


def send_view(client, visitor_id, path, headers=None, **extra):
    """Posts one page view and checks it was taken."""
    response = client.post(
        "/analytics/views",
        json={"visitor_id": visitor_id, "path": path, **extra},
        headers={**BROWSER_UA, **(headers or {})},
    )
    assert response.status_code == 204, response.text


def stored_views():
    """Every stored page view."""
    db = SessionLocal()
    try:
        return db.query(PageView).order_by(PageView.id).all()
    finally:
        db.close()


def test_view_is_stored_cleaned_up(client):
    send_view(client, STRANGER, "/dental/?share=secret#x", referrer="https://www.google.com/search?q=tyler")
    [view] = stored_views()
    assert view.path == "/dental"
    assert view.referrer_host == "google.com"
    assert view.login is None
    assert not view.is_mobile


def test_bots_are_dropped(client):
    send_view(client, STRANGER, "/", headers={"User-Agent": "Googlebot/2.1"})
    assert stored_views() == []


def test_admin_login_labels_the_view(client, admin_headers):
    send_view(client, TYLER_PHONE, "/kiln", headers=admin_headers)
    assert stored_views()[0].login == "Tyler"


def test_bad_token_counts_as_logged_out(client):
    send_view(client, STRANGER, "/", headers={"Authorization": "Bearer nonsense"})
    assert stored_views()[0].login is None


def test_summary_needs_admin(client):
    assert client.get("/analytics/summary").status_code in NO_BEARER_TOKEN_STATUSES


def test_summary_splits_out_known_visitors(client, admin_headers):
    send_view(client, STRANGER, "/kiln", headers=PHONE_UA)
    send_view(client, STRANGER, "/flies", headers=PHONE_UA)
    send_view(client, FRIEND, "/kiln", referrer="https://news.ycombinator.com/")
    # tyler's phone views before logging in still drop out once it's seen logged in
    send_view(client, TYLER_PHONE, "/kiln")
    send_view(client, TYLER_PHONE, "/opium-den", headers=admin_headers)
    send_view(client, "den-visitor-0000", "/opium-den/live", nickname="disco dan")

    response = client.get("/analytics/summary?days=7", headers=admin_headers)
    assert response.status_code == 200, response.text
    summary = response.json()

    assert summary["views"] == 3
    assert summary["visitors"] == 2
    assert summary["pages"][0] == {"key": "/kiln", "views": 2, "visitors": 2}
    assert summary["referrers"] == [{"key": "news.ycombinator.com", "views": 1, "visitors": 1}]
    assert {row["key"]: row["visitors"] for row in summary["devices"]} == {"phone": 1, "computer": 1}
    assert len(summary["daily"]) == 7
    assert summary["daily"][-1]["views"] == 3
    people = {person["name"]: person for person in summary["people"]}
    assert set(people) == {"Tyler", "disco dan"}
    assert people["Tyler"]["views"] == 2
    assert people["Tyler"]["last_path"] == "/opium-den"


def test_clean_path_and_referrer():
    assert clean_path("/") == "/"
    assert clean_path("/events/disco/") == "/events/disco"
    assert referrer_host("https://tyler-schwenk.com/kiln") is None
    assert referrer_host("https://opiumden.live/") is None
    assert referrer_host("not a url") is None


def test_range_starts_at_local_midnight():
    # 03:00 utc on the 10th is 19:00 on the 9th in pst, so a 1 day range starts 9th 00:00 pst
    now = datetime(2026, 12, 10, 3, 0)
    pst = timedelta(hours=-8)
    assert range_start(1, now, pst) == datetime(2026, 12, 9, 8, 0)

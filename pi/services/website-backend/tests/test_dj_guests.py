"""
Guest dj sign-ups end to end: asking to join, Tyler approving, logging in, icecast
checking the stream password, the booth's profile and links, and the public page.
"""

from datetime import datetime, timedelta

from app.config import settings
from app.database import SessionLocal
from app.models import DjGuest, DjSet, DjSetGuest
from app.routers.dj_guests import (
    ICECAST_AUTH_ACCEPT,
    ICECAST_AUTH_HEADER,
    LOGIN_STATE_OFF,
    LOGIN_STATE_WAITING,
)

SIGNUP = {
    "name": "Tracepoint",
    "handle": "Tracepoint",
    "email": "tommy@example.com",
    "password": "spin-it-back",
    "note": "tommy from the disco",
}
INVITE_URL = "https://login.tailscale.com/admin/invite/abc123"
GUEST_TEST_SET_DURATION_S = 3600


def sign_up(client, **overrides) -> int:
    """Asks to join with SIGNUP (plus any overrides) and returns the response status."""
    return client.post("/dj/guests/signup", json={**SIGNUP, **overrides}).status_code


def log_in(client, handle: str = "tracepoint", password: str = SIGNUP["password"]):
    """Logs a guest dj in and returns the response."""
    return client.post("/dj/guests/login", data={"username": handle, "password": password})


def guest_headers(client) -> dict:
    """Logs the approved guest in and returns their Authorization header."""
    response = log_in(client)
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def approve(client, admin_headers) -> dict:
    """Signs up, approves the request, and returns the admin's view of the guest."""
    assert sign_up(client) == 204
    guest_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]
    response = client.post(f"/dj/guests/{guest_id}/approve", headers=admin_headers)
    assert response.status_code == 200, response.text
    return response.json()


def stream_auth(client, mount: str, password: str) -> bool:
    """Asks the backend what icecast would: may this password stream to this mount?"""
    response = client.post("/dj/guests/stream-auth", data={"action": "stream_auth", "mount": mount, "user": "source", "pass": password})
    assert response.status_code == 200
    return response.headers.get(ICECAST_AUTH_HEADER) == ICECAST_AUTH_ACCEPT


def test_waiting_request_cannot_log_in(client, admin_headers):
    assert sign_up(client) == 204

    refused = log_in(client)
    assert refused.status_code == 403
    assert refused.json()["detail"]["state"] == LOGIN_STATE_WAITING
    listed = client.get("/dj/guests", headers=admin_headers).json()
    assert listed[0]["handle"] == "tracepoint"
    assert listed[0]["approved_at"] is None
    assert listed[0]["signup_note"] == SIGNUP["note"]


def test_no_invite_until_the_shared_one_is_set(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "DJ_GUEST_TAILSCALE_INVITE_URL", "")
    approve(client, admin_headers)

    assert client.get("/dj/guests/me", headers=guest_headers(client)).json()["tailscale_invite_url"] is None


def test_taken_and_reserved_handles_are_refused(client):
    assert sign_up(client) == 204
    assert sign_up(client, email="other@example.com") == 409
    assert sign_up(client, handle="live") == 409
    assert sign_up(client, handle="-bad-") == 422


def test_approval_turns_the_login_on_with_a_stream_password(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "DJ_GUEST_TAILSCALE_INVITE_URL", INVITE_URL)
    approved = approve(client, admin_headers)
    assert approved["is_active"] is True
    assert approved["has_stream_password"] is True

    me = client.get("/dj/guests/me", headers=guest_headers(client)).json()
    assert me["tailscale_invite_url"] == INVITE_URL
    assert me["mount"] == "tracepoint"
    assert len(me["stream_password"]) == 32


def test_stream_auth_takes_only_the_right_password_on_their_mount(client, admin_headers):
    guest = approve(client, admin_headers)
    headers = guest_headers(client)
    password = client.get("/dj/guests/me", headers=headers).json()["stream_password"]

    assert stream_auth(client, "/tracepoint", password)
    assert not stream_auth(client, "/tracepoint", "wrong")
    assert not stream_auth(client, "/live", password)
    assert not stream_auth(client, "/someone-else", password)

    renewed = client.post("/dj/guests/me/stream-password", headers=headers).json()["stream_password"]
    assert not stream_auth(client, "/tracepoint", password)
    assert stream_auth(client, "/tracepoint", renewed)

    client.patch(f"/dj/guests/{guest['id']}", json={"is_active": False}, headers=admin_headers)
    assert not stream_auth(client, "/tracepoint", renewed)
    refused = log_in(client)
    assert refused.status_code == 403
    assert refused.json()["detail"]["state"] == LOGIN_STATE_OFF


def test_links_show_on_the_public_profile_with_their_sets(client, admin_headers):
    guest = approve(client, admin_headers)
    links = [{"label": "SoundCloud", "url": "soundcloud.com/tracepoint"}]
    response = client.patch("/dj/guests/me", json={"bio": "deep cuts", "links": links}, headers=guest_headers(client))
    assert response.status_code == 200, response.text
    with SessionLocal() as db:
        started = datetime(2026, 3, 1, 20)
        ended = started + timedelta(seconds=GUEST_TEST_SET_DURATION_S)
        dj_set = DjSet(started_at=started, ended_at=ended, duration_s=GUEST_TEST_SET_DURATION_S, size_bytes=1, file_path="x.mp3")
        db.add(dj_set)
        db.flush()
        db.add(DjSetGuest(set_id=dj_set.id, guest_id=guest["id"]))
        db.commit()

    profile = client.get("/dj/guests/profiles/tracepoint").json()

    assert profile["bio"] == "deep cuts"
    assert profile["links"] == [{"label": "SoundCloud", "url": "https://soundcloud.com/tracepoint"}]
    assert [dj_set["dj"]["handle"] for dj_set in profile["sets"]] == ["tracepoint"]
    assert [dj["handle"] for dj in client.get("/dj/guests/profiles").json()] == ["tracepoint"]


def test_waiting_requests_have_no_public_profile(client):
    assert sign_up(client) == 204
    assert client.get("/dj/guests/profiles/tracepoint").status_code == 404
    assert client.get("/dj/guests/profiles").json() == []


def test_turning_down_frees_the_handle_but_approved_guests_stay(client, admin_headers):
    assert sign_up(client) == 204
    waiting_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]
    assert client.delete(f"/dj/guests/{waiting_id}", headers=admin_headers).status_code == 204
    assert sign_up(client) == 204

    guest = approve_existing(client, admin_headers)
    assert client.delete(f"/dj/guests/{guest['id']}", headers=admin_headers).status_code == 409


def approve_existing(client, admin_headers) -> dict:
    """Approves the one waiting request and returns the admin's view of it."""
    guest_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]
    return client.post(f"/dj/guests/{guest_id}/approve", json={}, headers=admin_headers).json()


def test_admin_password_reset_lets_them_back_in(client, admin_headers):
    guest = approve(client, admin_headers)
    new_password = client.post(f"/dj/guests/{guest['id']}/password", headers=admin_headers).json()["password"]

    assert log_in(client).status_code == 401
    assert log_in(client, password=new_password).status_code == 200


def test_guest_admin_endpoints_need_the_admin(client, admin_headers):
    approve(client, admin_headers)
    headers = guest_headers(client)
    assert client.get("/dj/guests", headers=headers).status_code == 403
    with SessionLocal() as db:
        assert db.query(DjGuest).count() == 1

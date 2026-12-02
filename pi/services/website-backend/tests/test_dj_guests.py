"""
Guest dj sign-ups end to end: asking to join, Tyler approving, logging in, icecast
checking the stream password, the booth's profile and links, and the public page.
"""

import io
from datetime import datetime, timedelta

from app.config import settings
from app.database import SessionLocal
from app.dj_password_reset import RESET_QUERY_PARAM
from app.dj_stream import known_mounts
from app.models import DjGuest, DjSet, DjSetGuest, User
from app.routers.dj_guests import ICECAST_AUTH_ACCEPT, ICECAST_AUTH_HEADER
from PIL import Image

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
    assert sign_up(client) == 201
    guest_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]
    response = client.post(f"/dj/guests/{guest_id}/approve", headers=admin_headers)
    assert response.status_code == 200, response.text
    return response.json()


def add_finished_set(file_path: str, guest_id: int | None = None) -> int:
    """Adds a finished hour-long set (a guest's, or Tyler's without guest_id) and returns its id."""
    with SessionLocal() as db:
        started = datetime(2026, 3, 1, 20)
        ended = started + timedelta(seconds=GUEST_TEST_SET_DURATION_S)
        dj_set = DjSet(started_at=started, ended_at=ended, duration_s=GUEST_TEST_SET_DURATION_S, size_bytes=1, file_path=file_path)
        db.add(dj_set)
        db.flush()
        if guest_id is not None:
            db.add(DjSetGuest(set_id=dj_set.id, guest_id=guest_id))
        db.commit()
        return dj_set.id


def stream_auth(client, mount: str, password: str) -> bool:
    """Asks the backend what icecast would: may this password stream to this mount?"""
    response = client.post("/dj/guests/stream-auth", data={"action": "stream_auth", "mount": mount, "user": "source", "pass": password})
    assert response.status_code == 200
    return response.headers.get(ICECAST_AUTH_HEADER) == ICECAST_AUTH_ACCEPT


def waiting_headers(client) -> dict:
    """Signs up and returns the Authorization header that gives, with the account still waiting."""
    response = client.post("/dj/guests/signup", json=SIGNUP)
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def tiny_photo() -> dict:
    """A small png, as an upload."""
    content = io.BytesIO()
    Image.new("RGB", (8, 8), "red").save(content, "PNG")
    return {"file": ("me.png", content.getvalue(), "image/png")}


def test_a_waiting_account_opens_its_own_profile_but_no_secrets(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "DJ_GUEST_TAILSCALE_INVITE_URL", INVITE_URL)
    headers = waiting_headers(client)

    me = client.get("/dj/guests/me", headers=headers).json()
    assert me["is_waiting"] is True
    assert me["stream_password"] is None and me["tailscale_invite_url"] is None
    edited = client.patch("/dj/guests/me", json={"bio": "deep cuts"}, headers=headers)
    assert edited.status_code == 200 and edited.json()["tailscale_invite_url"] is None

    # the same login works once they're approved, and then it all shows
    approve_existing(client, admin_headers)
    me = client.get("/dj/guests/me", headers=headers).json()
    assert me["is_waiting"] is False
    assert me["tailscale_invite_url"] == INVITE_URL and len(me["stream_password"]) == 32


def test_a_waiting_account_gets_nothing_else(client):
    headers = waiting_headers(client)
    set_id = add_finished_set("tyler.mp3")

    assert client.post("/dj/guests/me/stream-password", headers=headers).status_code == 403
    assert client.get("/dj/alerts/audience", headers=headers).status_code == 403
    assert client.patch(f"/dj/sets/{set_id}", json={"title": "mine"}, headers=headers).status_code == 403
    assert client.delete(f"/dj/sets/{set_id}", headers=headers).status_code == 403
    assert client.get("/dj/guests", headers=headers).status_code == 403
    assert not stream_auth(client, "/tracepoint", "")


def test_a_waiting_photo_is_only_for_their_booth(client, admin_headers):
    headers = waiting_headers(client)
    uploaded = client.put("/dj/guests/me/photo", files=tiny_photo(), headers=headers)
    assert uploaded.status_code == 200, uploaded.text
    me = uploaded.json()
    url = f"/dj/guests/{me['id']}/photo"

    assert client.get(url).status_code == 404
    assert client.get(url, params={"key": "wrong"}).status_code == 404
    assert client.get(url, params={"key": me["photo_key"]}).status_code == 200

    approve_existing(client, admin_headers)
    assert client.get(url).status_code == 200
    assert client.get("/dj/guests/me", headers=headers).json()["photo_key"] is None


def test_a_turned_down_token_does_not_open_the_next_account(client, admin_headers):
    old_headers = waiting_headers(client)
    guest_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]
    assert client.delete(f"/dj/guests/{guest_id}", headers=admin_headers).status_code == 204
    assert client.get("/dj/guests/me", headers=old_headers).status_code == 401

    assert sign_up(client, handle="someone-new") == 201
    with SessionLocal() as db:
        newcomer = db.query(DjGuest).one()
        # sqlite hands the freed id out again, which is what makes this matter
        assert newcomer.id == guest_id
        newcomer.created_at = newcomer.created_at + timedelta(minutes=1)
        db.commit()
    assert client.get("/dj/guests/me", headers=old_headers).status_code == 401


def test_setup_ticks_are_kept_and_connecting_is_noticed(client, admin_headers):
    headers = waiting_headers(client)
    for step in ("tailscale", "sound", "tailscale"):
        ticked = client.put("/dj/guests/me/setup", json={"step": step, "done": True}, headers=headers)
        assert ticked.status_code == 200, ticked.text
    assert sorted(ticked.json()["setup_done"]) == ["sound", "tailscale"]
    unticked = client.put("/dj/guests/me/setup", json={"step": "sound", "done": False}, headers=headers)
    assert unticked.json()["setup_done"] == ["tailscale"]
    assert client.put("/dj/guests/me/setup", json={"step": "nope", "done": True}, headers=headers).status_code == 422

    approve_existing(client, admin_headers)
    me = client.get("/dj/guests/me", headers=headers).json()
    assert me["setup_done"] == ["tailscale"]
    assert not stream_auth(client, "/tracepoint", "wrong")
    assert client.get("/dj/guests/me", headers=headers).json()["first_connected_at"] is None
    assert stream_auth(client, "/tracepoint", me["stream_password"])
    connected = client.get("/dj/guests/me", headers=headers).json()["first_connected_at"]
    assert connected is not None
    assert stream_auth(client, "/tracepoint", me["stream_password"])
    assert client.get("/dj/guests/me", headers=headers).json()["first_connected_at"] == connected


def test_waiting_accounts_can_log_in_again_and_are_listed(client, admin_headers):
    assert sign_up(client) == 201

    assert log_in(client).status_code == 200
    listed = client.get("/dj/guests", headers=admin_headers).json()
    assert listed[0]["handle"] == "tracepoint"
    assert listed[0]["approved_at"] is None
    assert listed[0]["signup_note"] == SIGNUP["note"]


def test_no_invite_until_the_shared_one_is_set(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "DJ_GUEST_TAILSCALE_INVITE_URL", "")
    approve(client, admin_headers)

    assert client.get("/dj/guests/me", headers=guest_headers(client)).json()["tailscale_invite_url"] is None


def test_taken_and_reserved_handles_are_refused(client):
    assert sign_up(client) == 201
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
    assert log_in(client).status_code == 403
    assert client.get("/dj/guests/me", headers=headers).status_code == 401


def test_links_show_on_the_public_profile_with_their_sets(client, admin_headers):
    guest = approve(client, admin_headers)
    links = [{"label": "SoundCloud", "url": "soundcloud.com/tracepoint"}]
    response = client.patch("/dj/guests/me", json={"bio": "deep cuts", "links": links}, headers=guest_headers(client))
    assert response.status_code == 200, response.text
    add_finished_set("x.mp3", guest["id"])

    profile = client.get("/dj/guests/profiles/tracepoint").json()

    assert profile["bio"] == "deep cuts"
    assert profile["links"] == [{"label": "SoundCloud", "url": "https://soundcloud.com/tracepoint"}]
    assert [dj_set["dj"]["handle"] for dj_set in profile["sets"]] == ["tracepoint"]
    assert [dj["handle"] for dj in client.get("/dj/guests/profiles").json()] == ["tracepoint"]


def test_waiting_requests_have_no_public_profile(client):
    assert sign_up(client) == 201
    assert client.get("/dj/guests/profiles/tracepoint").status_code == 404
    assert client.get("/dj/guests/profiles").json() == []


def test_turning_down_frees_the_handle_but_approved_guests_stay(client, admin_headers):
    assert sign_up(client) == 201
    waiting_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]
    assert client.delete(f"/dj/guests/{waiting_id}", headers=admin_headers).status_code == 204
    assert sign_up(client) == 201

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


def test_a_private_set_is_only_for_its_guest_and_the_admin(client, admin_headers, tmp_path):
    guest = approve(client, admin_headers)
    headers = guest_headers(client)
    recording = tmp_path / "set.mp3"
    recording.write_bytes(b"mp3")
    set_id = add_finished_set(str(recording), guest["id"])

    response = client.patch(f"/dj/sets/{set_id}", json={"is_private": True}, headers=headers)
    assert response.status_code == 200, response.text
    key = response.json()["access_key"]
    assert response.json()["is_private"] and key

    # the public: not listed, not on their page, and every read 404s
    assert client.get("/dj/sets").json() == []
    assert client.get("/dj/guests/profiles/tracepoint").json()["sets"] == []
    for path in ("", "/audio", "/chat", "/people"):
        assert client.get(f"/dj/sets/{set_id}{path}").status_code == 404
    assert client.get(f"/dj/sets/{set_id}/audio?key=wrong").status_code == 404

    # the guest and the admin still have it, and the key opens the audio
    assert [dj_set["id"] for dj_set in client.get("/dj/sets", headers=headers).json()] == [set_id]
    assert [dj_set["access_key"] for dj_set in client.get("/dj/sets", headers=admin_headers).json()] == [key]
    assert client.get(f"/dj/sets/{set_id}/audio?key={key}").status_code == 200

    # public again: back for everyone, without a key
    response = client.patch(f"/dj/sets/{set_id}", json={"is_private": False}, headers=headers)
    assert response.json()["access_key"] is None
    assert [dj_set["id"] for dj_set in client.get("/dj/sets").json()] == [set_id]


def test_tylers_sets_cannot_be_private(client, admin_headers):
    set_id = add_finished_set("tyler.mp3")
    response = client.patch(f"/dj/sets/{set_id}", json={"is_private": True}, headers=admin_headers)
    assert response.status_code == 409
    assert [dj_set["id"] for dj_set in client.get("/dj/sets").json()] == [set_id]


def make_admin_dj() -> int:
    """Gives the admin account its own dj profile, handle "tyler", the way create_dj_guest.py --admin does, and returns its id."""
    with SessionLocal() as db:
        admin = db.query(User).filter(User.is_superuser.is_(True)).one()
        dj = DjGuest(username="tyler", mount="tyler", hashed_password="unusable", name="Tyler", user_id=admin.id, approved_at=datetime(2026, 1, 1))
        db.add(dj)
        db.commit()
        return dj.id


def test_the_admin_login_opens_tylers_own_booth(client, admin_headers):
    assert client.get("/dj/guests/me", headers=admin_headers).status_code == 403
    make_admin_dj()

    me = client.get("/dj/guests/me", headers=admin_headers).json()
    assert me["handle"] == "tyler" and me["is_admin_dj"] and me["stream_password"] is None
    response = client.patch("/dj/guests/me", json={"bio": "the house"}, headers=admin_headers)
    assert response.status_code == 200, response.text
    assert client.get("/dj/guests/profiles/tyler").json()["bio"] == "the house"
    # no stream password of his own (he's on /live), and not one to approve or turn off
    assert client.post("/dj/guests/me/stream-password", headers=admin_headers).status_code == 409
    assert client.get("/dj/guests", headers=admin_headers).json() == []


def test_live_is_credited_to_the_admins_dj_profile(client, admin_headers):
    approve(client, admin_headers)
    assert known_mounts()[settings.DJ_STREAM_MOUNT] is None
    dj_id = make_admin_dj()

    mounts = known_mounts()

    assert mounts[settings.DJ_STREAM_MOUNT] == dj_id
    # his handle isn't a mount anyone streams to
    assert "/tyler" not in mounts
    assert "/tracepoint" in mounts


def test_alerts_can_be_for_all_djs_or_one(client, admin_headers, monkeypatch):
    monkeypatch.setattr("app.routers.dj_alerts.mail_configured", lambda: True)
    guest = approve(client, admin_headers)
    headers = guest_headers(client)

    assert client.post("/dj/alerts/signup", json={"email": "everyone@example.com"}).status_code == 202
    assert client.post("/dj/alerts/signup", json={"email": "fan@example.com", "dj_id": guest["id"]}).status_code == 202
    assert client.post("/dj/alerts/signup", json={"email": "x@example.com", "dj_id": 999}).status_code == 404

    # off air, an alert's about the sender: tracepoint reaches both, the admin (no dj profile) only "all"
    assert client.get("/dj/alerts/audience", headers=headers).json()["subscribers"] == 2
    assert client.get("/dj/alerts/audience", headers=admin_headers).json()["subscribers"] == 1
    listed = {row["email"]: row for row in client.get("/dj/alerts/subscribers", headers=admin_headers).json()}
    assert listed["fan@example.com"]["all_djs"] is False
    assert listed["fan@example.com"]["followed_dj_ids"] == [guest["id"]]

    # signing up again for everyone widens it
    assert client.post("/dj/alerts/signup", json={"email": "fan@example.com"}).status_code == 202
    assert client.get("/dj/alerts/audience", headers=admin_headers).json()["subscribers"] == 2


def ask_for_reset(client, login: str, monkeypatch) -> list:
    """Asks for a reset link and returns the reset emails that would've gone out."""
    sent = []
    monkeypatch.setattr("app.routers.dj_guests.send_quietly", lambda email: sent.append(email))
    response = client.post("/dj/guests/password-reset", json={"login": login})
    assert response.status_code == 204, response.text
    return sent


def token_from(email) -> str:
    """Pulls the reset token out of a reset email's link."""
    return email.body.split(f"{RESET_QUERY_PARAM}=", 1)[1].split()[0]


def test_reset_link_sets_a_new_password_and_works_once(client, admin_headers, monkeypatch):
    approve(client, admin_headers)
    sent = ask_for_reset(client, "@Tracepoint", monkeypatch)
    assert len(sent) == 1 and sent[0].to == SIGNUP["email"]
    token = token_from(sent[0])

    confirmed = client.post("/dj/guests/password-reset/confirm", json={"token": token, "new_password": "brand-new-pass"})
    assert confirmed.status_code == 200, confirmed.text
    me = client.get("/dj/guests/me", headers={"Authorization": f"Bearer {confirmed.json()['access_token']}"})
    assert me.status_code == 200
    assert log_in(client, password="brand-new-pass").status_code == 200
    assert log_in(client).status_code == 401

    again = client.post("/dj/guests/password-reset/confirm", json={"token": token, "new_password": "another-pass"})
    assert again.status_code == 400


def test_reset_by_email_answers_the_same_for_nobody(client, admin_headers, monkeypatch):
    approve(client, admin_headers)
    assert len(ask_for_reset(client, SIGNUP["email"].upper(), monkeypatch)) == 1
    assert ask_for_reset(client, "nobody@example.com", monkeypatch) == []


def test_waiting_requests_get_no_reset_link(client, monkeypatch):
    assert sign_up(client) == 201
    assert ask_for_reset(client, "tracepoint", monkeypatch) == []


def test_a_reset_token_is_not_a_login(client, admin_headers, monkeypatch):
    approve(client, admin_headers)
    token = token_from(ask_for_reset(client, "tracepoint", monkeypatch)[0])
    assert client.get("/dj/guests/me", headers={"Authorization": f"Bearer {token}"}).status_code == 403
    assert client.get("/dj/guests", headers={"Authorization": f"Bearer {token}"}).status_code == 403

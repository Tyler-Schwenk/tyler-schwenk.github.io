"""
Den member accounts end to end: signing up, logging in as a member, a dj or Tyler, one
password for both halves of an account, becoming a dj, and deleting all of it.
"""

from datetime import datetime, timedelta

import jwt
import pytest
from app.config import settings
from app.database import SessionLocal
from app.dj_room import hash_key
from app.dj_stream import LiveStream, watcher
from app.models import DjChatMessage, DjGuest, DjRoomPhoto, DjRoomVisit, DjSet, DjSetCoDj, User
from app.routers.dj_room import room_photos_dir

from tests.conftest import TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD
from tests.test_dj_guests import (
    SIGNUP,
    add_finished_set,
    approve,
    log_in,
    sign_up,
    tiny_photo,
)

MEMBER = {"email": "Ana@Example.com", "password": "poppy-seeds", "name": "ana", "avatar": 4}
NEW_PASSWORD = "different-seeds"
ROOM = "tracepoint"


def make_member(client, **overrides) -> dict:
    """Signs a member up and returns the login."""
    response = client.post("/den/signup", json={**MEMBER, **overrides})
    assert response.status_code == 201, response.text
    return response.json()


def den_login(client, login: str = MEMBER["email"], password: str = MEMBER["password"]):
    """Logs in to the app and returns the response."""
    return client.post("/den/login", data={"username": login, "password": password})


def bearer(login: dict) -> dict:
    """The Authorization header a login gives."""
    return {"Authorization": f"Bearer {login['access_token']}"}


def approve_first(client, admin_headers) -> dict:
    """Approves the one waiting request."""
    guest_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]
    return client.post(f"/dj/guests/{guest_id}/approve", headers=admin_headers).json()


@pytest.fixture
def sent_mail(monkeypatch):
    """Collects the emails the background tasks would send."""
    sent = []

    async def collect(email):
        if email is not None:
            sent.append(email)

    monkeypatch.setattr("app.routers.den_members.send_quietly", collect)
    return sent


@pytest.fixture
def on_air(monkeypatch):
    """Lets a test put a dj on air."""
    streams = {}
    monkeypatch.setattr(watcher, "streams", streams)

    def go_live(guest_id: int | None = None) -> LiveStream:
        streams[ROOM] = LiveStream(f"/{ROOM}", guest_id, datetime(2026, 12, 1, 20))
        return streams[ROOM]

    return go_live


def test_signing_up_logs_in_and_lowercases_the_email(client):
    login = make_member(client)

    me = client.get("/den/me", headers=bearer(login)).json()
    assert me == login["member"]
    assert me["email"] == "ana@example.com" and me["name"] == "ana" and me["avatar"] == 4 and me["dj"] is None
    assert den_login(client).status_code == 200
    assert den_login(client, password="nope").status_code == 401


def test_an_email_only_gets_one_account(client):
    make_member(client)
    assert client.post("/den/signup", json={**MEMBER, "email": "ana@example.com"}).status_code == 409


def test_a_djs_email_logs_in_instead_of_signing_up(client):
    assert sign_up(client) == 201
    assert client.post("/den/signup", json={**MEMBER, "email": SIGNUP["email"]}).status_code == 409
    login = den_login(client, SIGNUP["email"], SIGNUP["password"])
    assert login.json()["member"]["dj"]["handle"] == "tracepoint"


@pytest.mark.parametrize("name", ["   ", "f4ggot", "NIGGAS"])
def test_blank_and_blocked_names_are_turned_away(client, name):
    assert client.post("/den/signup", json={**MEMBER, "name": name}).status_code == 422


def test_a_dj_from_the_site_gets_the_same_member_every_time(client, admin_headers):
    approve(client, admin_headers)

    first = den_login(client, "@Tracepoint", SIGNUP["password"]).json()
    second = den_login(client, "tracepoint", SIGNUP["password"]).json()

    assert first["member"]["id"] == second["member"]["id"]
    assert first["member"]["owner_key"] == second["member"]["owner_key"]
    assert first["member"]["email"] == SIGNUP["email"]
    booth = client.get("/dj/guests/me", headers=bearer(first))
    assert booth.status_code == 200 and len(booth.json()["stream_password"]) == 32


def test_knowing_a_djs_email_does_not_open_their_booth(client):
    # a dj row whose email belongs to a member, which nobody's proved is theirs
    make_member(client)
    assert sign_up(client, email=MEMBER["email"]) == 201

    login = den_login(client).json()

    assert login["member"]["dj"] is None
    dj_login = den_login(client, "tracepoint", SIGNUP["password"]).json()
    assert dj_login["member"]["id"] != login["member"]["id"] and dj_login["member"]["email"] is None


def test_the_admin_logs_in_as_his_own_dj_not_the_admin(client, admin_headers):
    with SessionLocal() as db:
        admin = db.query(User).one()
        db.add(DjGuest(username="tyler", mount="tyler", name="Tyler", hashed_password="x", user_id=admin.id, approved_at=datetime(2026, 1, 1)))
        db.commit()
    other_set = add_finished_set("someone.mp3")

    login = den_login(client, TEST_ADMIN_EMAIL.upper(), TEST_ADMIN_PASSWORD).json()

    headers = bearer(login)
    assert login["member"]["is_admin_member"] and login["member"]["dj"]["is_admin_dj"]
    assert client.get("/dj/guests", headers=headers).status_code == 403
    assert client.patch(f"/dj/sets/{other_set}", json={"title": "x"}, headers=headers).status_code == 403
    assert client.post("/den/me/delete", json={"current_password": TEST_ADMIN_PASSWORD}, headers=headers).status_code == 409


def test_changing_the_password_changes_both_and_logs_out_everywhere_else(client, admin_headers):
    approve(client, admin_headers)
    old = den_login(client, "tracepoint", SIGNUP["password"]).json()
    member_id = old["member"]["id"]
    an_hour_ago = datetime.now().timestamp() - 3600
    earlier_token = jwt.encode(
        {"sub": f"member:{member_id}", "scope": "member", "iat": an_hour_ago, "exp": an_hour_ago + 7200}, settings.JWT_SECRET, "HS256"
    )

    change = {"current_password": SIGNUP["password"], "new_password": NEW_PASSWORD}
    new = client.put("/den/me/password", json=change, headers=bearer(old))

    assert new.status_code == 200, new.text
    assert client.get("/den/me", headers=bearer(new.json())).status_code == 200
    assert client.get("/den/me", headers=bearer({"access_token": earlier_token})).status_code == 401
    assert log_in(client, password=NEW_PASSWORD).status_code == 200
    assert log_in(client).status_code == 401


def test_a_password_reset_from_the_site_changes_the_apps_too(client, admin_headers):
    guest = approve(client, admin_headers)
    den_login(client, "tracepoint", SIGNUP["password"])

    password = client.post(f"/dj/guests/{guest['id']}/password", headers=admin_headers).json()["password"]

    assert den_login(client, "tracepoint", password).status_code == 200
    assert den_login(client, "tracepoint", SIGNUP["password"]).status_code == 401


def test_a_reset_link_works_once(client, sent_mail):
    make_member(client)
    assert client.post("/den/password-reset", json={"login": "nobody@example.com"}).status_code == 204
    assert sent_mail == []
    assert client.post("/den/password-reset", json={"login": MEMBER["email"]}).status_code == 204
    token = sent_mail[0].body.split("/reset?reset=")[1].split()[0]

    confirm = {"token": token, "new_password": NEW_PASSWORD}
    assert client.post("/den/password-reset/confirm", json=confirm).status_code == 200
    assert client.post("/den/password-reset/confirm", json=confirm).status_code == 400
    assert den_login(client, password=NEW_PASSWORD).status_code == 200
    # a member's link isn't good for the booth's reset, or the other way around
    assert client.post("/dj/guests/password-reset/confirm", json=confirm).status_code == 400


def test_changing_email_takes_the_password(client):
    headers = bearer(make_member(client))
    make_member(client, email="bo@example.com")

    def change(email: str, password: str = MEMBER["password"]) -> int:
        return client.put("/den/me/email", json={"email": email, "current_password": password}, headers=headers).status_code

    assert change("new@example.com", "wrong") == 403
    assert change("bo@example.com") == 409
    assert change("new@example.com") == 200
    assert den_login(client, "new@example.com").status_code == 200


def test_becoming_a_dj_keeps_one_login(client, admin_headers):
    login = make_member(client)
    headers = bearer(login)
    assert client.get("/dj/guests/me", headers=headers).status_code == 403

    asked = client.post("/den/me/dj", json={"name": "Ana", "handle": "ana-spins", "note": "hi"}, headers=headers)

    assert asked.status_code == 201, asked.text
    assert asked.json()["dj"]["is_waiting"] and asked.json()["dj"]["stream_password"] is None
    assert client.post("/den/me/dj", json={"name": "Ana", "handle": "again"}, headers=headers).status_code == 409
    assert client.get("/dj/alerts/audience", headers=headers).status_code == 403
    approve_first(client, admin_headers)
    assert client.get("/den/me", headers=headers).json()["dj"]["stream_password"]
    assert client.get("/dj/alerts/audience", headers=headers).status_code == 200
    assert log_in(client, "ana-spins", MEMBER["password"]).status_code == 200


def test_a_turned_off_dj_keeps_their_member_login(client, admin_headers):
    guest = approve(client, admin_headers)
    headers = bearer(den_login(client, "tracepoint", SIGNUP["password"]).json())
    client.patch(f"/dj/guests/{guest['id']}", json={"is_active": False}, headers=admin_headers)

    assert client.get("/dj/guests/me", headers=headers).status_code == 403
    me = client.get("/den/me", headers=headers).json()
    assert me["dj"]["is_active"] is False and me["dj"]["is_waiting"] is False


def test_a_picture_works_any_time_and_only_for_them(client, on_air):
    login = make_member(client)
    me = client.put("/den/me/photo", files=tiny_photo(), headers=bearer(login)).json()
    assert client.get(f"/dj/room/photos/{me['photo_id']}").status_code == 200

    on_air()
    check_in = {"nickname": "ana", "room": ROOM, "photo_id": me["photo_id"]}
    assert client.post("/dj/room", json={**check_in, "owner_key": "someone-elses-key-123"}).status_code == 403
    assert client.post("/dj/room", json={**check_in, "owner_key": me["owner_key"]}).status_code == 200

    assert client.delete("/den/me/photo", headers=bearer(login)).json()["photo_id"] is None
    assert client.get(f"/dj/room/photos/{me['photo_id']}").status_code == 404


def test_deleting_an_account_takes_everything_of_theirs_and_nothing_else(client, on_air):
    login = make_member(client)
    headers, key = bearer(login), login["member"]["owner_key"]
    photo_id = client.put("/den/me/photo", files=tiny_photo(), headers=headers).json()["photo_id"]
    on_air()
    client.post("/dj/room", json={"nickname": "ana", "room": ROOM, "photo_id": photo_id, "owner_key": key})
    client.post("/dj/chat", json={"nickname": "ana", "content": "hi", "room": ROOM, "owner_key": key})
    client.post("/dj/chat", json={"nickname": "bo", "content": "hey", "room": ROOM, "owner_key": "bo-owner-key-0123456"})

    assert client.post("/den/me/delete", json={"current_password": "wrong"}, headers=headers).status_code == 403
    assert client.post("/den/me/delete", json={"current_password": MEMBER["password"]}, headers=headers).status_code == 204

    assert client.get("/den/me", headers=headers).status_code == 401
    assert [message["nickname"] for message in client.get("/dj/chat", params={"room": ROOM}).json()] == ["bo"]
    assert client.get("/dj/room", params={"room": ROOM}).json()["people"] == []
    with SessionLocal() as db:
        assert db.query(DjRoomPhoto).count() == 0
        assert db.query(DjRoomVisit).filter(DjRoomVisit.author_key_hash == hash_key(key)).count() == 0
        assert db.query(DjChatMessage).count() == 1
    assert not list(room_photos_dir().rglob(f"*{photo_id}*.png"))
    # the id's never handed out again, so the old token can't open the next account
    assert make_member(client)["member"]["id"] != login["member"]["id"]


def test_deleting_the_dj_side_takes_their_sets_but_not_ones_they_joined(client, admin_headers, on_air, tmp_path):
    guest = approve(client, admin_headers)
    headers = bearer(den_login(client, "tracepoint", SIGNUP["password"]).json())
    recording = tmp_path / "own.mp3"
    recording.write_bytes(b"audio")
    own_set = add_finished_set(str(recording), guest["id"])
    joined_set = add_finished_set(str(tmp_path / "joined.mp3"))
    with SessionLocal() as db:
        db.add(DjSetCoDj(set_id=joined_set, guest_id=guest["id"], added_at=datetime(2026, 3, 1)))
        db.commit()
    confirm = {"current_password": SIGNUP["password"]}

    on_air(guest["id"])
    assert client.post("/den/me/dj/delete", json=confirm, headers=headers).status_code == 409
    watcher.streams.clear()
    deleted = client.post("/den/me/dj/delete", json=confirm, headers=headers)

    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["dj"] is None
    assert not recording.exists()
    assert client.get("/dj/guests/profiles/tracepoint").status_code == 404
    sets = client.get("/dj/sets").json()
    assert [(dj_set["id"], dj_set["co_djs"]) for dj_set in sets] == [(joined_set, [])]
    with SessionLocal() as db:
        assert db.get(DjSet, own_set) is None


def test_an_expired_login_can_not_be_refreshed(client):
    login = make_member(client)
    assert client.post("/den/refresh", headers=bearer(login)).status_code == 200
    past = datetime.now().timestamp() - timedelta(days=1).total_seconds()
    expired = jwt.encode({"sub": f"member:{login['member']['id']}", "scope": "member", "iat": past, "exp": past + 60}, settings.JWT_SECRET, "HS256")
    assert client.post("/den/refresh", headers=bearer({"access_token": expired})).status_code == 401


def test_other_logins_do_not_open_a_member_account(client, admin_headers):
    assert client.get("/den/me", headers=admin_headers).status_code == 403

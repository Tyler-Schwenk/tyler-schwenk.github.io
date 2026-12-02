"""
Adding other djs to a set (a b2b off one pair of decks): who can, and where it shows.
"""

from datetime import datetime, timedelta

from app.database import SessionLocal
from app.dj_stream import LiveStream, watcher
from app.models import DjGuest, DjSet, DjSetCoDj, DjSetGuest
from app.routers.auth import hash_password

PASSWORD = "spin-it-back"
ROOM = "owner"
STARTED_AT = datetime(2026, 3, 1, 20)
SET_DURATION_S = 3600


def make_dj(handle: str, **overrides) -> int:
    """Adds an approved dj and returns its id."""
    fields = {
        "username": handle,
        "mount": handle,
        "name": handle.title(),
        "hashed_password": hash_password(PASSWORD),
        "approved_at": STARTED_AT,
    }
    with SessionLocal() as db:
        dj = DjGuest(**{**fields, **overrides})
        db.add(dj)
        db.commit()
        return dj.id


def make_set(dj_id: int | None, file_path: str = "x.mp3", live: bool = False) -> int:
    """Adds a set (finished unless live), a dj's or nobody's, and returns its id."""
    with SessionLocal() as db:
        dj_set = DjSet(started_at=STARTED_AT, file_path=file_path, room=ROOM)
        if not live:
            dj_set.ended_at = STARTED_AT + timedelta(seconds=SET_DURATION_S)
            dj_set.duration_s = SET_DURATION_S
            dj_set.size_bytes = 1
        if dj_id is not None:
            dj_set.guest_link = DjSetGuest(guest_id=dj_id)
        db.add(dj_set)
        db.commit()
        return dj_set.id


def headers_for(client, handle: str) -> dict:
    """Logs a dj in and returns their Authorization header."""
    response = client.post("/dj/guests/login", data={"username": handle, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def handles(djs: list[dict]) -> list[str]:
    """The djs' handles, in order."""
    return [dj["handle"] for dj in djs]


def test_an_added_dj_shows_on_the_set_and_on_both_pages(client):
    owner_id, friend_id = make_dj("owner"), make_dj("friend")
    set_id = make_set(owner_id)
    headers = headers_for(client, "owner")

    # adding twice is the same as once
    for _ in range(2):
        response = client.put(f"/dj/sets/{set_id}/djs/{friend_id}", headers=headers)
        assert response.status_code == 200, response.text
        assert handles(response.json()) == ["friend"]

    dj_set = client.get(f"/dj/sets/{set_id}").json()
    assert dj_set["dj"]["handle"] == "owner" and handles(dj_set["co_djs"]) == ["friend"]
    for handle in ("owner", "friend"):
        assert [row["id"] for row in client.get(f"/dj/guests/profiles/{handle}").json()["sets"]] == [set_id]

    assert client.delete(f"/dj/sets/{set_id}/djs/{friend_id}", headers=headers).json() == []
    assert client.get("/dj/guests/profiles/friend").json()["sets"] == []


def test_the_admin_can_add_djs_to_anyones_set(client, admin_headers):
    owner_id, friend_id = make_dj("owner"), make_dj("friend")
    set_id = make_set(owner_id)
    assert handles(client.put(f"/dj/sets/{set_id}/djs/{friend_id}", headers=admin_headers).json()) == ["friend"]
    assert client.delete(f"/dj/sets/{set_id}/djs/{friend_id}", headers=admin_headers).json() == []


def test_an_added_dj_can_only_take_themselves_off(client):
    owner_id, friend_id, other_id = make_dj("owner"), make_dj("friend"), make_dj("other")
    set_id = make_set(owner_id)
    owner, friend = headers_for(client, "owner"), headers_for(client, "friend")
    for dj_id in (friend_id, other_id):
        client.put(f"/dj/sets/{set_id}/djs/{dj_id}", headers=owner)

    assert client.patch(f"/dj/sets/{set_id}", json={"title": "mine"}, headers=friend).status_code == 403
    assert client.delete(f"/dj/sets/{set_id}", headers=friend).status_code == 403
    assert client.delete(f"/dj/sets/{set_id}/djs/{other_id}", headers=friend).status_code == 403
    assert handles(client.delete(f"/dj/sets/{set_id}/djs/{friend_id}", headers=friend).json()) == ["other"]
    # off it, so there's no way back on without its dj
    assert client.put(f"/dj/sets/{set_id}/djs/{friend_id}", headers=friend).status_code == 403


def test_who_cannot_be_added(client, admin_headers):
    owner_id = make_dj("owner")
    waiting_id, off_id = make_dj("waiting", approved_at=None), make_dj("off", is_active=False)
    set_id = make_set(owner_id)
    headers = headers_for(client, "owner")

    for dj_id, refused in ((owner_id, 409), (waiting_id, 404), (off_id, 404), (999, 404)):
        assert client.put(f"/dj/sets/{set_id}/djs/{dj_id}", headers=headers).status_code == refused
    nobodys_id = make_set(None)
    assert client.put(f"/dj/sets/{nobodys_id}/djs/{owner_id}", headers=admin_headers).status_code == 409


def test_a_private_set_is_for_its_added_djs_too(client):
    owner_id, friend_id = make_dj("owner"), make_dj("friend")
    make_dj("other")
    set_id = make_set(owner_id)
    owner = headers_for(client, "owner")
    client.put(f"/dj/sets/{set_id}/djs/{friend_id}", headers=owner)
    client.patch(f"/dj/sets/{set_id}", json={"is_private": True}, headers=owner)

    for handle, sees_it in (("owner", True), ("friend", True), ("other", False)):
        headers = headers_for(client, handle)
        assert bool(client.get("/dj/sets", headers=headers).json()) is sees_it
        assert (client.get(f"/dj/sets/{set_id}", headers=headers).status_code == 200) is sees_it
    # private stays off the public pages, the added dj's too
    assert client.get("/dj/guests/profiles/friend").json()["sets"] == []


def test_an_added_dj_shows_while_the_set_is_live(client, monkeypatch):
    owner_id, friend_id = make_dj("owner"), make_dj("friend")
    set_id = make_set(owner_id, live=True)
    monkeypatch.setattr(LiveStream, "recording_set_id", property(lambda self: set_id))
    monkeypatch.setitem(watcher.streams, ROOM, LiveStream(f"/{ROOM}", owner_id, None))

    response = client.put(f"/dj/sets/{set_id}/djs/{friend_id}", headers=headers_for(client, "owner"))
    assert response.status_code == 200, response.text

    stream = client.get("/dj/status").json()["streams"][0]
    assert stream["dj"]["handle"] == "owner" and handles(stream["co_djs"]) == ["friend"]


def test_deleting_a_set_takes_its_added_djs_with_it(client, tmp_path):
    owner_id, friend_id = make_dj("owner"), make_dj("friend")
    set_id = make_set(owner_id, str(tmp_path / "x.mp3"))
    headers = headers_for(client, "owner")
    client.put(f"/dj/sets/{set_id}/djs/{friend_id}", headers=headers)

    assert client.delete(f"/dj/sets/{set_id}", headers=headers).status_code == 204
    with SessionLocal() as db:
        assert db.query(DjSetCoDj).count() == 0

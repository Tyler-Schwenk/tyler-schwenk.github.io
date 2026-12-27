"""
The live room's presence: coming in from the room's page or from the stream itself,
staying in while your stream plays, stepping out, and coming back. See app/dj_room.py
and routers/dj_room.py.
"""

from datetime import datetime

import pytest
from app import dj_room
from app.dj_room import (
    FORGET_AFTER_S,
    PRESENCE_TIMEOUT_S,
    ROOM_CHARACTER_COUNT,
    LiveRoom,
    UnknownListenerError,
    hash_key,
)
from app.dj_stream import LiveStream, watcher
from app.models.dj import author_id
from app.routers.dj_room import NOT_IN_ROOM_DETAIL

ALICE_KEY = "alice-owner-key-0123456789"
BOB_KEY = "bob-owner-key-0123456789ab"
ALICE = hash_key(ALICE_KEY)
BOB = hash_key(BOB_KEY)
# a few seconds past the point someone counts as stepped out
JUST_PAST_TIMEOUT_S = PRESENCE_TIMEOUT_S + 5
SET_STARTED_AT = datetime(2026, 12, 1, 20, 0)
ROOM = "tracepoint"
OTHER_ROOM = "live"
# the tests have no icecast, so a stream the room lets through fails after that with this
NO_ICECAST_STATUS = 503


class FakeClock:
    """Stands in for time.monotonic in app/dj_room.py, moved along by hand."""

    def __init__(self) -> None:
        """Starts at an arbitrary moment."""
        self.now_s = 1000.0

    def __call__(self) -> float:
        """the current fake time."""
        return self.now_s


@pytest.fixture
def clock(monkeypatch):
    """A hand-moved clock for the room."""
    fake = FakeClock()
    monkeypatch.setattr(dj_room.time, "monotonic", fake)
    return fake


@pytest.fixture
def on_air(monkeypatch):
    """ROOM's stream is live, with an empty room. Nothing's recording, so no ffmpeg."""
    stream = LiveStream(f"/{ROOM}", None, SET_STARTED_AT)
    monkeypatch.setattr(watcher, "streams", {ROOM: stream})
    return stream


def room_people(client, room: str = ROOM) -> list[dict]:
    """who a room's page sees in it."""
    return client.get("/dj/room", params={"room": room}).json()["people"]


def names(room: LiveRoom) -> list[str]:
    """who's in the room right now, in arrival order."""
    return [person.nickname for person in room.people()]


def listen(client, listener: str, room: str = ROOM, **params):
    """asks for a room's live stream as this listener, with whatever name and look params."""
    return client.get("/dj/live", params={"room": room, "listener": listener, **params})


def test_a_playing_stream_keeps_someone_in_past_the_timeout(clock):
    room = LiveRoom()
    room.check_in("alice", ALICE, avatar=3)

    clock.now_s += PRESENCE_TIMEOUT_S - 5
    room.touch(ALICE)
    clock.now_s += PRESENCE_TIMEOUT_S - 5

    assert names(room) == ["alice"]


def test_without_check_ins_or_a_stream_they_step_out(clock):
    room = LiveRoom()
    room.check_in("alice", ALICE, avatar=3)

    clock.now_s += JUST_PAST_TIMEOUT_S

    assert names(room) == []


def test_a_stream_brings_someone_back_as_they_were(clock):
    room = LiveRoom()
    room.check_in("alice", ALICE, avatar=3)
    clock.now_s += JUST_PAST_TIMEOUT_S

    result = room.touch(ALICE)

    assert result.new_visit
    assert (result.person.nickname, result.person.avatar) == ("alice", 3)
    assert names(room) == ["alice"]


def test_coming_back_gets_a_free_character_if_theirs_was_taken(clock):
    room = LiveRoom()
    room.check_in("alice", ALICE, avatar=3)
    clock.now_s += JUST_PAST_TIMEOUT_S
    room.check_in("bob", BOB, avatar=3)

    result = room.touch(ALICE)

    assert result.person.avatar != 3
    assert result.person.avatar < ROOM_CHARACTER_COUNT


def test_touching_someone_who_never_came_in_fails(clock):
    room = LiveRoom()

    with pytest.raises(UnknownListenerError):
        room.touch(ALICE)


def test_someone_who_stepped_out_long_ago_is_forgotten(clock):
    room = LiveRoom()
    room.check_in("alice", ALICE, avatar=3)
    clock.now_s += FORGET_AFTER_S + 1

    with pytest.raises(UnknownListenerError):
        room.touch(ALICE)


def test_leaving_steps_out_but_the_stream_can_bring_them_back(clock):
    room = LiveRoom()
    room.check_in("alice", ALICE, avatar=3)

    assert room.leave(ALICE) is not None
    assert names(room) == []
    assert room.leave(ALICE) is None

    room.touch(ALICE)
    assert names(room) == ["alice"]


def test_a_stepped_out_name_and_character_are_free_for_others(clock):
    room = LiveRoom()
    room.check_in("alice", ALICE, avatar=3)
    clock.now_s += JUST_PAST_TIMEOUT_S

    room.check_in("alice", BOB, avatar=3)

    assert names(room) == ["alice"]


def test_the_stream_brings_you_in_from_your_name_and_look(client, on_air):
    response = listen(client, ALICE, name="  alice  ", avatar=2)

    assert response.status_code == NO_ICECAST_STATUS
    assert room_people(client) == [{"nickname": "alice", "avatar": 2, "photo_id": None, "author_id": author_id(ALICE)}]


def test_the_stream_needs_a_name_and_a_look(client, on_air):
    assert client.get("/dj/live", params={"room": ROOM}).status_code == 403
    assert listen(client, ALICE, avatar=2).status_code == 403
    response = listen(client, ALICE, name="alice")

    assert response.status_code == 403
    assert response.json()["detail"] == NOT_IN_ROOM_DETAIL
    assert room_people(client) == []


def test_the_stream_wont_take_a_name_someone_else_has_this_set(client, on_air):
    check_in = client.post("/dj/room", json={"nickname": "alice", "owner_key": ALICE_KEY, "avatar": 2, "room": ROOM})
    assert check_in.status_code == 200, check_in.text

    response = listen(client, BOB, name="ALICE", avatar=4)

    assert response.status_code == 403
    assert "alice" in response.json()["detail"].lower()


def test_the_stream_takes_a_free_character_if_yours_is_gone(client, on_air):
    client.post("/dj/room", json={"nickname": "alice", "owner_key": ALICE_KEY, "avatar": 2, "room": ROOM})

    assert listen(client, BOB, name="bob", avatar=2).status_code == NO_ICECAST_STATUS

    people = {person["nickname"]: person["avatar"] for person in room_people(client)}
    assert people["alice"] == 2
    assert people["bob"] not in (2, None)


def test_two_rooms_live_at_once_keep_their_own_people(client, on_air, monkeypatch):
    other = LiveStream(f"/{OTHER_ROOM}", None, datetime(2026, 12, 1, 21, 0))
    monkeypatch.setitem(watcher.streams, OTHER_ROOM, other)

    assert listen(client, ALICE, name="alice", avatar=2).status_code == NO_ICECAST_STATUS
    assert listen(client, BOB, room=OTHER_ROOM, name="bob", avatar=2).status_code == NO_ICECAST_STATUS

    assert [person["nickname"] for person in room_people(client)] == ["alice"]
    assert [person["nickname"] for person in room_people(client, OTHER_ROOM)] == ["bob"]


def test_a_name_held_in_one_room_is_free_in_another(client, on_air, monkeypatch):
    other = LiveStream(f"/{OTHER_ROOM}", None, datetime(2026, 12, 1, 21, 0))
    monkeypatch.setitem(watcher.streams, OTHER_ROOM, other)
    assert listen(client, ALICE, name="kyle", avatar=2).status_code == NO_ICECAST_STATUS

    assert listen(client, BOB, room=OTHER_ROOM, name="kyle", avatar=2).status_code == NO_ICECAST_STATUS
    # and the first room's claim survived the second room's
    assert listen(client, BOB, name="kyle", avatar=4).status_code == 403


def test_an_off_air_room_is_closed(client, on_air):
    assert listen(client, ALICE, room=OTHER_ROOM, name="alice", avatar=2).status_code == 503
    check_in = client.post("/dj/room", json={"nickname": "alice", "owner_key": ALICE_KEY, "avatar": 2, "room": OTHER_ROOM})
    assert check_in.status_code == 409
    sent = client.post("/dj/chat", json={"nickname": "alice", "content": "hi", "owner_key": ALICE_KEY, "room": OTHER_ROOM})
    assert sent.status_code == 409


def test_chat_stays_in_its_room(client, on_air):
    sent = client.post("/dj/chat", json={"nickname": "alice", "content": "hi", "owner_key": ALICE_KEY, "room": ROOM})
    assert sent.status_code == 201, sent.text

    assert [m["content"] for m in client.get("/dj/chat", params={"room": ROOM}).json()] == ["hi"]
    assert client.get("/dj/chat", params={"room": OTHER_ROOM}).json() == []

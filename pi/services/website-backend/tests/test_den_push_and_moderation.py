"""
Live alerts to phones, alongside or without email, and keeping the rooms ok: blocked words,
reports and bans.
"""

from datetime import datetime

import httpx
import pytest
from app import den_push
from app.database import SessionLocal
from app.dj_room import hash_key
from app.dj_stream import LiveStream, watcher
from app.mailer import MailServerError
from app.models import DenPushDevice, DjSet, DjSetGuest
from app.word_filter import has_blocked_word

from tests.test_den_members import bearer, make_member
from tests.test_dj_guests import approve, guest_headers

PHONE = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]"
OTHER_PHONE = "ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]"
ROOM = "tracepoint"
ALICE_KEY = "alice-owner-key-0123456789"
ALERT = {"subject": "sunrise set", "body": "come through"}


class FakeExpo:
    """Stands in for expo's push service: takes everything, except the tokens in gone, or nothing when it's down."""

    def __init__(self) -> None:
        """Up, with every phone reachable."""
        self.sent: list[dict] = []
        self.gone: set[str] = set()
        self.is_down = False

    def handle(self, request: httpx.Request) -> httpx.Response:
        """answers a send with a ticket per message."""
        if self.is_down:
            return httpx.Response(500)
        messages = httpx.Response(200, content=request.content).json()
        self.sent += [message for message in messages if message["to"] not in self.gone]
        refused = {"status": "error", "message": "gone", "details": {"error": den_push.GONE_ERROR}}
        return httpx.Response(200, json={"data": [refused if m["to"] in self.gone else {"status": "ok", "id": "x"} for m in messages]})


@pytest.fixture
def expo(monkeypatch):
    """A fake expo behind app/den_push.py's http client."""
    fake = FakeExpo()
    real_client = httpx.AsyncClient
    monkeypatch.setattr(den_push.httpx, "AsyncClient", lambda **_: real_client(transport=httpx.MockTransport(fake.handle)))
    return fake


@pytest.fixture
def live_dj(client, admin_headers, monkeypatch):
    """The approved dj, on air and recording. Returns their login header."""
    guest = approve(client, admin_headers)
    with SessionLocal() as db:
        dj_set = DjSet(started_at=datetime(2026, 12, 1, 20), file_path="a.mp3", room=ROOM)
        dj_set.guest_link = DjSetGuest(guest_id=guest["id"])
        db.add(dj_set)
        db.commit()
        set_id = dj_set.id
    stream = LiveStream(f"/{ROOM}", guest["id"], datetime(2026, 12, 1, 20))
    monkeypatch.setattr(LiveStream, "recording_set_id", property(lambda _: set_id))
    monkeypatch.setattr(watcher, "streams", {ROOM: stream})
    return guest_headers(client)


def save_phone(client, token: str = PHONE, all_djs: bool = True, dj_ids: list[int] | None = None, headers: dict | None = None):
    """Signs a phone up for alerts."""
    return client.put("/den/push", json={"token": token, "all_djs": all_djs, "dj_ids": dj_ids or []}, headers=headers)


def say(client, content: str = "hi", nickname: str = "alice", key: str = ALICE_KEY):
    """Sends a chat message."""
    return client.post("/dj/chat", json={"nickname": nickname, "content": content, "room": ROOM, "owner_key": key})


def test_an_alert_reaches_phones_with_no_email_set_up(client, live_dj, expo):
    assert save_phone(client).status_code == 204
    assert client.get("/dj/alerts/audience", headers=live_dj).json() == {"subscribers": 1, "phones": 1}

    sent = client.post("/dj/alerts/send", json=ALERT, headers=live_dj)

    assert sent.status_code == 200, sent.text
    assert sent.json()["sent"] == 1 and sent.json()["pushed"] == 1
    assert expo.sent[0]["title"] == "Live now: sunrise set"
    assert expo.sent[0]["data"] == {"link": f"/room?room={ROOM}"}
    assert client.post("/dj/alerts/send", json=ALERT, headers=live_dj).status_code == 409


def test_a_phone_only_hears_about_djs_it_follows(client, admin_headers, live_dj, expo):
    dj_id = client.get("/dj/guests/me", headers=live_dj).json()["id"]
    save_phone(client, PHONE, all_djs=False, dj_ids=[dj_id, 999])
    save_phone(client, OTHER_PHONE, all_djs=False)

    client.post("/dj/alerts/send", json=ALERT, headers=live_dj)

    assert [message["to"] for message in expo.sent] == [PHONE]


def test_changing_what_a_phone_wants_replaces_it(client, live_dj):
    dj_id = client.get("/dj/guests/me", headers=live_dj).json()["id"]
    for _ in range(2):
        assert save_phone(client, all_djs=False, dj_ids=[dj_id]).status_code == 204
    assert client.get("/dj/alerts/audience", headers=live_dj).json()["phones"] == 1

    save_phone(client, all_djs=False)
    assert client.get("/dj/alerts/audience", headers=live_dj).json()["phones"] == 0
    assert client.post("/den/push/off", json={"token": PHONE}).status_code == 204
    assert client.post("/den/push/off", json={"token": PHONE}).status_code == 204
    with SessionLocal() as db:
        assert db.query(DenPushDevice).count() == 0


def test_a_phone_thats_gone_is_forgotten(client, live_dj, expo):
    save_phone(client, PHONE)
    save_phone(client, OTHER_PHONE)
    expo.gone = {PHONE}

    assert client.post("/dj/alerts/send", json=ALERT, headers=live_dj).json()["pushed"] == 1
    assert client.get("/dj/alerts/audience", headers=live_dj).json()["phones"] == 1


def test_an_alert_nobody_got_can_be_sent_again(client, live_dj, expo, monkeypatch):
    async def no_mail_server(_emails):
        raise MailServerError("down")

    monkeypatch.setattr("app.routers.dj_alerts.mail_configured", lambda: True)
    monkeypatch.setattr("app.routers.dj_alerts.send_emails", no_mail_server)
    client.post("/dj/alerts/signup", json={"email": "a@example.com"})
    save_phone(client)
    expo.is_down = True
    assert client.post("/dj/alerts/send", json=ALERT, headers=live_dj).status_code == 502

    # phones got it but the mail server's still down: that counts as sent
    expo.is_down = False
    sent = client.post("/dj/alerts/send", json=ALERT, headers=live_dj)
    assert sent.status_code == 200 and sent.json()["pushed"] == 1 and sent.json()["failed_count"] == 1


def test_a_junk_token_is_turned_away(client):
    assert save_phone(client, "https://example.com").status_code == 422


def test_being_approved_reaches_the_djs_phone(client, admin_headers, expo):
    headers = bearer(make_member(client))
    save_phone(client, all_djs=False, headers=headers)
    client.post("/den/me/dj", json={"name": "Ana", "handle": "ana-spins"}, headers=headers)
    guest_id = client.get("/dj/guests", headers=admin_headers).json()[0]["id"]

    client.post(f"/dj/guests/{guest_id}/approve", headers=admin_headers)

    assert [message["data"]["link"] for message in expo.sent] == ["/booth"]


@pytest.mark.parametrize("text", ["you n1gger", "FAGGOTS!!", "tr4nny", "niggggger", "kíke"])
def test_slurs_are_caught(text):
    assert has_blocked_word(text)


@pytest.mark.parametrize("text", ["what the fuck", "spicy", "snigger", "Niger is lovely", "raccoon", "van dyken", "con", ""])
def test_ordinary_words_are_not(text):
    assert not has_blocked_word(text)


def test_blocked_words_do_not_get_into_the_room(client, live_dj):
    assert say(client, "you faggot").status_code == 422
    assert say(client, "hi", nickname="k1ke").status_code == 422
    check_in = {"nickname": "k1ke", "owner_key": ALICE_KEY, "avatar": 1, "room": ROOM}
    assert client.post("/dj/room", json=check_in).status_code == 422
    listen = {"room": ROOM, "listener": hash_key(ALICE_KEY), "name": "k1ke", "avatar": 1}
    assert client.get("/dj/live", params=listen).status_code == 403


def test_author_ids_match_across_the_room_and_chat_and_are_not_the_key(client, live_dj):
    message = say(client).json()
    client.post("/dj/room", json={"nickname": "alice", "owner_key": ALICE_KEY, "avatar": 1, "room": ROOM})
    person = client.get("/dj/room", params={"room": ROOM}).json()["people"][0]

    assert message["author_id"] == person["author_id"]
    assert message["author_id"] not in hash_key(ALICE_KEY)


def test_reporting_and_banning(client, admin_headers, live_dj, monkeypatch):
    notices = []

    async def collect(email):
        notices.append(email)

    monkeypatch.setattr("app.routers.dj_moderation.send_quietly", collect)
    message = say(client, "something awful").json()
    client.post("/dj/room", json={"nickname": "alice", "owner_key": ALICE_KEY, "avatar": 1, "room": ROOM})
    assert client.post("/dj/reports", json={"message_id": message["id"], "reason": "hate"}).status_code == 204
    by_person = {"author_id": message["author_id"], "room": ROOM, "reason": "spam", "note": " again "}
    assert client.post("/dj/reports", json=by_person).status_code == 204
    assert client.post("/dj/reports", json={"message_id": 999, "reason": "spam"}).status_code == 404
    assert client.post("/dj/reports", json={"reason": "spam"}).status_code == 404
    assert len(notices) == 2

    assert client.get("/dj/reports", headers=live_dj).status_code == 403
    newest, oldest = client.get("/dj/reports", headers=admin_headers).json()
    assert (oldest["content"], oldest["is_banned"]) == ("something awful", False)
    assert (newest["nickname"], newest["note"], newest["content"]) == ("alice", "again", None)

    assert client.post(f"/dj/reports/{oldest['id']}/ban", headers=admin_headers).status_code == 204
    assert client.get("/dj/room", params={"room": ROOM}).json()["people"] == []
    assert say(client, nickname="someone new").status_code == 403
    listen = {"room": ROOM, "listener": hash_key(ALICE_KEY), "name": "alice", "avatar": 1}
    assert client.get("/dj/live", params=listen).status_code == 403
    assert say(client, nickname="bo", key="bo-owner-key-0123456").status_code == 201

    ban = client.get("/dj/bans", headers=admin_headers).json()[0]
    assert ban["nickname"] == "alice"
    assert client.delete(f"/dj/bans/{ban['id']}", headers=admin_headers).status_code == 204
    assert say(client).status_code == 201
    assert oldest["message_id"] == message["id"]
    client.delete(f"/dj/chat/{message['id']}", headers=admin_headers)
    still_listed = client.get("/dj/reports", headers=admin_headers).json()[1]
    assert (still_listed["message_id"], still_listed["content"]) == (None, "something awful")
    assert client.delete(f"/dj/reports/{oldest['id']}", headers=admin_headers).status_code == 204
    assert len(client.get("/dj/reports", headers=admin_headers).json()) == 1

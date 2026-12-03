"""The library's borrow form: who the email goes to, what's in it, and when it's refused."""

import pytest
from app.config import settings
from app.mailer import MailServerError, build_message

BORROW_EMAIL = "tyler@example.com"
REQUEST = {
    "book_title": "East of Eden",
    "book_author": "John Steinbeck",
    "name": "Kyle",
    "contact": "kyle@example.com",
    "note": "I'll trade you\nDune for it",
}


@pytest.fixture
def sent(monkeypatch) -> list:
    """Turns mail on with a recipient and catches what would be sent instead of sending it."""
    outbox: list = []

    async def fake_send(emails):
        """records the batch and says nothing failed."""
        outbox.extend(emails)
        return []

    monkeypatch.setattr(settings, "LIBRARY_BORROW_EMAIL", BORROW_EMAIL)
    monkeypatch.setattr("app.routers.library.mail_configured", lambda: True)
    monkeypatch.setattr("app.routers.library.send_emails", fake_send)
    return outbox


def test_a_request_emails_tyler_and_replies_to_them(client, sent):
    res = client.post("/library/borrow", json=REQUEST)
    assert res.status_code == 204
    [email] = sent
    assert email.to == BORROW_EMAIL
    assert email.subject == "Kyle wants to borrow East of Eden"
    assert "East of Eden by John Steinbeck" in email.body
    assert "I'll trade you\nDune for it" in email.body
    assert email.headers == {"Reply-To": "kyle@example.com"}


def test_a_phone_contact_gets_no_reply_to_and_no_note_says_none(client, sent, monkeypatch):
    monkeypatch.setattr(settings, "MAIL_FROM", "Den <den@example.com>")
    res = client.post("/library/borrow", json={**REQUEST, "contact": "555 123 4567", "note": "   "})
    assert res.status_code == 204
    [email] = sent
    assert email.headers == {}
    assert "Their note: none" in email.body
    # builds without complaint, so it'd really go out
    assert build_message(email)["To"] == BORROW_EMAIL


def test_a_line_break_cant_reach_the_subject(client, sent):
    res = client.post("/library/borrow", json={**REQUEST, "name": "Kyle\r\nBcc: someone@example.com"})
    assert res.status_code == 204
    assert "\n" not in sent[0].subject


def test_blank_fields_are_refused(client, sent):
    res = client.post("/library/borrow", json={**REQUEST, "name": "  "})
    assert res.status_code == 422
    assert sent == []


def test_no_recipient_means_the_form_is_off(client, sent, monkeypatch):
    monkeypatch.setattr(settings, "LIBRARY_BORROW_EMAIL", "")
    assert client.post("/library/borrow", json=REQUEST).status_code == 503
    assert sent == []


def test_a_dead_mail_server_is_a_502(client, sent, monkeypatch):
    async def broken_send(emails):
        """fails like a mail server that won't take the login."""
        raise MailServerError("login refused")

    monkeypatch.setattr("app.routers.library.send_emails", broken_send)
    assert client.post("/library/borrow", json=REQUEST).status_code == 502

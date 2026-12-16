"""
Smoke tests: every router answers its main read endpoint, admin-only endpoints turn away
anonymous callers, and the public write flows (Public Square, RSVPs) work end to end.
"""

from pathlib import Path

import pytest
from app.config import settings
from app.database import SessionLocal
from app.dependencies import KILN_EDITOR_SCOPE, kiln_editor_subject
from app.models import Video
from app.routers.auth import create_access_token

from tests.conftest import NO_BEARER_TOKEN_STATUSES, TEST_ADMIN_EMAIL

# routers with an open read endpoint: (name, path)
PUBLIC_READS = [
    ("galleries", "/galleries"),
    ("videos", "/videos"),
    ("recipes", "/recipes"),
    ("recipe tags", "/recipes/tags"),
    ("public square", "/public-square/posts"),
    ("fly kills", "/fly-kills"),
    ("kiln status", "/kiln/status"),
    ("kiln firings", "/kiln/firings"),
    ("monitor", "/monitor"),
    ("dj status", "/dj/status"),
    ("dj sets", "/dj/sets"),
    ("dj chat", "/dj/chat?room=live"),
    ("dj room", "/dj/room?room=live"),
    ("dj live trace", "/dj/live/trace?room=live"),
]

# endpoints that need the admin's token: (name, method, path)
ADMIN_ONLY = [
    ("rsvps", "get", "/events/rsvp"),
    ("presence", "get", "/presence"),
    ("display control state", "get", "/display-control/state"),
    ("entrance status", "get", "/entrance/status"),
    ("bluetooth status", "get", "/bluetooth/status"),
    ("kiln readings", "get", "/kiln/readings"),
    ("dj alert subscribers", "get", "/dj/alerts/subscribers"),
    ("dj alert audience", "get", "/dj/alerts/audience"),
    ("dj room photos", "get", "/dj/room/photos"),
    ("delete post", "delete", "/public-square/posts/1"),
]


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_root(client):
    assert client.get("/").json()["docs"] == "/docs"


@pytest.mark.parametrize(("name", "path"), PUBLIC_READS, ids=[name for name, _ in PUBLIC_READS])
def test_public_read_endpoints(client, name, path):
    response = client.get(path)
    assert response.status_code == 200, response.text


@pytest.mark.parametrize(("name", "method", "path"), ADMIN_ONLY, ids=[name for name, _, _ in ADMIN_ONLY])
def test_admin_endpoints_reject_anonymous(client, name, method, path):
    response = getattr(client, method)(path)
    assert response.status_code in NO_BEARER_TOKEN_STATUSES, response.text


def test_admin_endpoints_accept_admin(client, admin_headers):
    assert client.get("/events/rsvp", headers=admin_headers).status_code == 200
    assert client.get("/presence", headers=admin_headers).status_code == 200


def test_login_rejects_bad_credentials(client, admin_headers):
    response = client.post("/auth/login", data={"username": TEST_ADMIN_EMAIL, "password": "wrong"})
    assert response.status_code == 401


def test_login_rejects_unknown_user(client):
    response = client.post("/auth/login", data={"username": "nobody@example.com", "password": "x"})
    assert response.status_code == 401


def test_kiosk_commands_need_the_kiosk_token(client):
    assert client.get("/display-control/kiosk/commands").status_code == 401
    ok = client.get("/display-control/kiosk/commands", headers={"X-Kiosk-Token": "test-kiosk-token"})
    assert ok.status_code == 200, ok.text


def test_kiln_readings_post_needs_the_kiln_token(client):
    response = client.post("/kiln/readings", json={"readings": []}, headers={"X-Kiln-Token": "wrong"})
    assert response.status_code == 401


def test_guest_dj_me_needs_login(client):
    assert client.get("/dj/guests/me").status_code in NO_BEARER_TOKEN_STATUSES


def test_kiln_notes_for_missing_firing_is_404(client):
    assert client.get("/kiln/firings/999/notes").status_code == 404


def test_pac_tyler_without_data_is_unavailable(client):
    assert client.get("/pac-tyler/coverage").status_code == 503


def test_pac_tyler_serves_its_data_file(client):
    data_dir = Path(settings.PAC_TYLER_DATA_DIR)
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "pac-tyler-coverage.json").write_text('{"percent_ridden": 12.5}')
    response = client.get("/pac-tyler/coverage")
    assert response.status_code == 200
    assert response.json() == {"percent_ridden": 12.5}


def test_rsvp_create_is_public_and_listed_for_admin(client, admin_headers):
    created = client.post(
        "/events/rsvp",
        json={"event_slug": "test-event", "name": "Pat", "contact_type": "email", "contact_value": "pat@example.com"},
    )
    assert created.status_code == 201, created.text
    listed = client.get("/events/rsvp", headers=admin_headers)
    assert [rsvp["name"] for rsvp in listed.json()] == ["Pat"]


def test_public_square_post_can_be_created_then_listed(client):
    created = client.post(
        "/public-square/posts",
        json={"title": "hello", "content": "first post", "nickname": "tester"},
    )
    assert created.status_code == 201, created.text
    listed = client.get("/public-square/posts")
    assert listed.status_code == 200
    body = listed.json()
    assert body["total"] == 1
    assert body["posts"][0]["title"] == "hello"


def test_public_square_vote_and_comment(client):
    post = client.post("/public-square/posts", json={"title": "t", "content": "c"}).json()
    comment = client.post(f"/public-square/posts/{post['id']}/comments", json={"content": "nice"})
    assert comment.status_code == 201, comment.text
    vote = client.post(f"/public-square/posts/{post['id']}/vote", json={"value": 1})
    assert vote.status_code == 200, vote.text


def _add_video(tmp_path: Path, *, is_public: bool) -> int:
    """Stores a one-file video row straight in the db and returns its id."""

    video_file = tmp_path / "clip.mp4"
    video_file.write_bytes(b"not really a video")
    thumb_file = tmp_path / "clip.jpg"
    thumb_file.write_bytes(b"not really a jpeg")
    db = SessionLocal()
    try:
        video = Video(
            filename="clip.mp4",
            file_path=str(video_file),
            thumbnail_path=str(thumb_file),
            title="clip",
            slug="clip",
            mime_type="video/mp4",
            file_size=video_file.stat().st_size,
            is_public=is_public,
        )
        db.add(video)
        db.commit()
        return video.id
    finally:
        db.close()


@pytest.mark.parametrize("suffix", ["stream", "thumbnail"])
def test_private_video_files_404_without_the_admin_token(client, tmp_path, suffix):
    video_id = _add_video(tmp_path, is_public=False)
    assert client.get(f"/videos/{video_id}/{suffix}").status_code == 404


@pytest.mark.parametrize("suffix", ["stream", "thumbnail"])
def test_private_video_files_are_served_to_the_admin(client, admin_headers, tmp_path, suffix):
    video_id = _add_video(tmp_path, is_public=False)
    assert client.get(f"/videos/{video_id}/{suffix}", headers=admin_headers).status_code == 200


@pytest.mark.parametrize("suffix", ["stream", "thumbnail"])
def test_public_video_files_are_served_to_anyone(client, tmp_path, suffix):
    video_id = _add_video(tmp_path, is_public=True)
    assert client.get(f"/videos/{video_id}/{suffix}").status_code == 200


def _add_public_cut(tmp_path: Path) -> None:
    (tmp_path / "clip-public.mp4").write_bytes(b"the public cut")


def test_public_cut_is_streamed_to_logged_out_viewers(client, tmp_path):
    video_id = _add_video(tmp_path, is_public=True)
    _add_public_cut(tmp_path)
    assert client.get(f"/videos/{video_id}/stream").content == b"the public cut"
    assert client.get(f"/videos/{video_id}/stream?token=not-a-jwt").content == b"the public cut"
    assert client.get(f"/videos/{video_id}").json()["has_public_cut"] is True


def test_full_video_is_streamed_to_a_login_token_in_the_query(client, admin_headers, tmp_path):
    video_id = _add_video(tmp_path, is_public=True)
    _add_public_cut(tmp_path)
    token = admin_headers["Authorization"].removeprefix("Bearer ")
    assert client.get(f"/videos/{video_id}/stream?token={token}").content == b"not really a video"


def test_removed_kiln_login_gets_the_public_cut(client, tmp_path):
    video_id = _add_video(tmp_path, is_public=True)
    _add_public_cut(tmp_path)
    token = create_access_token(kiln_editor_subject("gone"), scope=KILN_EDITOR_SCOPE)
    assert client.get(f"/videos/{video_id}/stream?token={token}").content == b"the public cut"

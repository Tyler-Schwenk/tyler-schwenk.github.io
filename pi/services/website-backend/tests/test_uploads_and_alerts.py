"""
Tests for the routes that stay `async` because they await upload reads or mail, and push
their db work to the threadpool: gallery photo upload, recipe create / add photos, the dj
alert send, and the waveform lookup.
"""

import io
from datetime import datetime

import pytest
from app.database import SessionLocal
from app.models import DjAlertSubscriber
from PIL import Image

from tests.conftest import NO_BEARER_TOKEN_STATUSES


def png_bytes(color: str = "red") -> bytes:
    """A tiny valid png."""
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8), color).save(buffer, format="PNG")
    return buffer.getvalue()


def photo_files(count: int = 1) -> list[tuple[str, tuple[str, bytes, str]]]:
    """Multipart `files` entries for `count` png uploads."""
    return [("files", (f"photo{i}.png", png_bytes(), "image/png")) for i in range(count)]


def test_gallery_photo_upload_and_list(client, admin_headers):
    gallery = client.post(
        "/galleries",
        json={"name": "Trip", "slug": "trip", "is_public": True},
        headers=admin_headers,
    )
    assert gallery.status_code == 201, gallery.text
    gallery_id = gallery.json()["id"]

    uploaded = client.post(
        f"/galleries/{gallery_id}/photos",
        files={"file": ("pic.png", png_bytes(), "image/png")},
        data={"title": "first"},
        headers=admin_headers,
    )
    assert uploaded.status_code == 201, uploaded.text
    assert uploaded.json()["title"] == "first"

    listed = client.get(f"/galleries/{gallery_id}/photos")
    assert [photo["title"] for photo in listed.json()] == ["first"]


def test_gallery_photo_upload_to_missing_gallery_is_404(client, admin_headers):
    response = client.post(
        "/galleries/999/photos",
        files={"file": ("pic.png", png_bytes(), "image/png")},
        headers=admin_headers,
    )
    assert response.status_code == 404


def test_gallery_photo_upload_rejects_non_images(client, admin_headers):
    gallery = client.post("/galleries", json={"name": "G", "slug": "g"}, headers=admin_headers).json()
    response = client.post(
        f"/galleries/{gallery['id']}/photos",
        files={"file": ("notes.txt", b"not an image", "text/plain")},
        headers=admin_headers,
    )
    assert response.status_code == 400


def test_recipe_create_with_photo_then_add_more(client, admin_headers):
    created = client.post(
        "/recipes",
        data={"name": "Toast", "tags": "easy, breakfast"},
        files=photo_files(1),
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert sorted(tag["name"] for tag in body["tags"]) == ["breakfast", "easy"]
    assert len(body["photos"]) == 1

    added = client.post(f"/recipes/{body['id']}/photos", files=photo_files(2), headers=admin_headers)
    assert added.status_code == 200, added.text
    assert [photo["display_order"] for photo in added.json()["photos"]] == [0, 1, 2]


def test_recipe_create_without_photos(client):
    created = client.post("/recipes", data={"name": "Water"})
    assert created.status_code == 201, created.text
    assert created.json()["photos"] == []


def test_recipe_bad_photo_leaves_nothing_behind(client):
    created = client.post(
        "/recipes",
        data={"name": "Broken"},
        files=[("files", ("bad.png", b"not an image", "image/png"))],
    )
    assert created.status_code == 400
    assert client.get("/recipes").json() == []


def test_add_photos_to_missing_recipe_is_404(client, admin_headers):
    response = client.post("/recipes/999/photos", files=photo_files(1), headers=admin_headers)
    assert response.status_code == 404


def test_alert_send_with_nobody_signed_up_is_409(client, admin_headers):
    response = client.post("/dj/alerts/send", json={"body": "live now"}, headers=admin_headers)
    assert response.status_code == 409


def test_alert_send_without_mail_configured_is_503(client, admin_headers):
    db = SessionLocal()
    try:
        db.add(DjAlertSubscriber(email="fan@example.com", token="t" * 32, created_at=datetime(2026, 1, 1)))
        db.commit()
    finally:
        db.close()
    response = client.post("/dj/alerts/send", json={"body": "live now"}, headers=admin_headers)
    assert response.status_code == 503


def test_waveform_for_missing_set_is_404(client):
    assert client.get("/dj/sets/999/waveform").status_code == 404


@pytest.mark.parametrize("path", ["/dj/alerts/send"])
def test_alert_send_needs_a_login(client, path):
    assert client.post(path, json={"body": "hi"}).status_code in NO_BEARER_TOKEN_STATUSES

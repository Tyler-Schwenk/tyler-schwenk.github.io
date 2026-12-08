"""
Dental records: nothing readable without the admin or a live share link, share links
made, used, expired and revoked, files and the zip served, private records kept from share
links, and a broken manifest turned into a clear 503.
"""

import io
import json
import zipfile
from datetime import timedelta
from pathlib import Path

import pytest
from app.config import settings
from app.database import SessionLocal
from app.dental_records import MANIFEST_FILENAME, ZIP_SUMMARY_FILENAME
from app.kiln_firings import utc_now_naive
from app.models import DentalShareLink
from app.routers.dental import hash_share_token

from tests.conftest import NO_BEARER_TOKEN_STATUSES

PDF_BYTES = b"%PDF-1.4 test"
JPG_BYTES = b"\xff\xd8\xff test"

MANIFEST = {
    "patient": {"name": "Test Patient", "dob": "2000-01-01"},
    "updated": "2026-12-01",
    "overview": {
        "reason": "Second opinion on what to do next.",
        "summary": "Two visits.",
        "alerts": ["no known allergies"],
        "good_to_know": ["grinds"],
        "open_items": ["crown on #31"],
        "key_dates": [{"label": "Last cleaning", "date": "2025-09-04", "note": "every 3-4 months"}, {"label": "Last panoramic"}],
        "not_included": ["the endodontist"],
        "key_records": ["np-report"],
    },
    "tooth_status": [{"teeth": ["31"], "status": "Crown", "detail": "deep decay", "watch": True}],
    "providers": [{"id": "perio", "name": "Dr. Perio", "role": "Periodontist"}],
    "visits": [
        {
            "date": "2025-11-05",
            "provider": "perio",
            "kind": "exam",
            "title": "New patient exam",
            "summary": "Looked around.",
            "clinical_notes": "line one\nline two",
            "teeth": ["31"],
            "records": ["np-report", "xray", "registration"],
        },
        {
            "date": "2026-01-14",
            "provider": "perio",
            "kind": "follow-up",
            "title": "Post-op check",
            "summary": "Healing well.",
            "clinical_notes": None,
            "teeth": [],
            "records": [],
        },
    ],
    "records": [
        {"id": "np-report", "file": "np report.pdf", "title": "NP report", "category": "report", "date": "2025-11-05", "provider": "perio"},
        {"id": "xray", "file": "imaging/xray.jpg", "title": "PA #30-31", "category": "imaging", "date": "2025-11-05", "teeth": ["30", "31"]},
        {"id": "registration", "file": "registration.jpg", "title": "Registration", "category": "registration", "private": True},
    ],
}


@pytest.fixture
def records_on_disk():
    """Writes the manifest and its three files into DENTAL_DIR."""
    base = Path(settings.DENTAL_DIR)
    (base / "imaging").mkdir(parents=True, exist_ok=True)
    (base / "np report.pdf").write_bytes(PDF_BYTES)
    (base / "imaging" / "xray.jpg").write_bytes(JPG_BYTES)
    (base / "registration.jpg").write_bytes(JPG_BYTES)
    (base / MANIFEST_FILENAME).write_text(json.dumps(MANIFEST), encoding="utf-8")
    yield base
    (base / MANIFEST_FILENAME).unlink(missing_ok=True)


def _make_share(client, admin_headers, days=30) -> str:
    """Makes a share link as the admin and returns its token."""
    response = client.post("/dental/shares", json={"label": "Dr. Next", "expires_in_days": days}, headers=admin_headers)
    assert response.status_code == 201, response.text
    return response.json()["token"]


@pytest.mark.parametrize("path", ["/dental", "/dental/files/np-report", "/dental/download"])
def test_reads_need_a_login_or_link(client, records_on_disk, path):
    assert client.get(path).status_code == 401
    assert client.get(path, headers={"X-Dental-Share": "made-up"}).status_code == 401


def test_share_admin_endpoints_turn_away_anonymous(client):
    assert client.get("/dental/shares").status_code in NO_BEARER_TOKEN_STATUSES
    assert client.post("/dental/shares", json={"label": "x"}).status_code in NO_BEARER_TOKEN_STATUSES
    assert client.delete("/dental/shares/1").status_code in NO_BEARER_TOKEN_STATUSES


def test_admin_reads_everything(client, admin_headers, records_on_disk):
    response = client.get("/dental", headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["viewer"]["kind"] == "admin"
    assert body["visits"][0]["clinical_notes"] == "line one\nline two"
    assert body["records"][1]["teeth"] == ["30", "31"]
    assert body["records"][2]["private"] is True
    assert client.get("/dental/files/registration", headers=admin_headers).status_code == 200


def test_share_links_never_see_private_records(client, admin_headers, records_on_disk):
    share = {"X-Dental-Share": _make_share(client, admin_headers)}

    body = client.get("/dental", headers=share).json()
    assert [record["id"] for record in body["records"]] == ["np-report", "xray"]
    assert body["visits"][0]["records"] == ["np-report", "xray"]
    assert client.get("/dental/files/registration", headers=share).status_code == 404

    with zipfile.ZipFile(io.BytesIO(client.get("/dental/download", headers=share).content)) as archive:
        assert "records/registration.jpg" not in archive.namelist()
        assert "Registration" not in archive.read(ZIP_SUMMARY_FILENAME).decode()
    with zipfile.ZipFile(io.BytesIO(client.get("/dental/download", headers=admin_headers).content)) as archive:
        assert "records/registration.jpg" in archive.namelist()


def test_share_link_reads_files_and_zip(client, admin_headers, records_on_disk):
    share = {"X-Dental-Share": _make_share(client, admin_headers)}

    body = client.get("/dental", headers=share).json()
    assert body["viewer"] == {"kind": "share", "label": "Dr. Next", "expires_at": body["viewer"]["expires_at"]}

    pdf = client.get("/dental/files/np-report", headers=share)
    assert pdf.status_code == 200
    assert pdf.content == PDF_BYTES
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.headers["cache-control"] == "private, no-store"
    assert pdf.headers["content-disposition"].startswith("inline")
    saved = client.get("/dental/files/np-report?download=true", headers=share)
    assert saved.headers["content-disposition"].startswith("attachment")

    zipped = client.get("/dental/download", headers=share)
    assert zipped.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zipped.content)) as archive:
        names = set(archive.namelist())
        assert names == {ZIP_SUMMARY_FILENAME, "records/np report.pdf", "records/imaging/xray.jpg"}
        readme = archive.read(ZIP_SUMMARY_FILENAME).decode()
    assert "Test Patient" in readme
    assert "line two" in readme
    assert "no known allergies" in readme
    assert "Last cleaning: 2025-09-04 (every 3-4 months)" in readme
    assert "Last panoramic: not in these records" in readme
    assert "#31 [watch]: Crown -- deep decay" in readme
    assert "the endodontist" in readme
    assert "Second opinion on what to do next." in readme
    assert readme.index("Post-op check") < readme.index("New patient exam")

    listed = client.get("/dental/shares", headers=admin_headers).json()
    assert listed[0]["last_used_at"] is not None
    assert "token" not in listed[0]


def test_unknown_record_and_missing_file_404(client, admin_headers, records_on_disk):
    assert client.get("/dental/files/nope", headers=admin_headers).status_code == 404
    (records_on_disk / "imaging" / "xray.jpg").unlink()
    response = client.get("/dental/files/xray", headers=admin_headers)
    assert response.status_code == 404
    assert "sync" in response.json()["detail"]


def test_expired_and_revoked_links_stop_working(client, admin_headers, records_on_disk):
    token = _make_share(client, admin_headers)
    db = SessionLocal()
    try:
        link = db.query(DentalShareLink).filter(DentalShareLink.token_hash == hash_share_token(token)).one()
        link.expires_at = utc_now_naive() - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()
    assert client.get("/dental", headers={"X-Dental-Share": token}).status_code == 401

    second = _make_share(client, admin_headers)
    share_id = client.get("/dental/shares", headers=admin_headers).json()[0]["id"]
    assert client.delete(f"/dental/shares/{share_id}", headers=admin_headers).status_code == 204
    assert client.get("/dental", headers={"X-Dental-Share": second}).status_code == 401


def test_missing_or_broken_manifest_is_503(client, admin_headers, records_on_disk):
    (records_on_disk / MANIFEST_FILENAME).unlink()
    assert client.get("/dental", headers=admin_headers).status_code == 503

    broken = {**MANIFEST, "visits": [{**MANIFEST["visits"][0], "provider": "nobody"}]}
    (records_on_disk / MANIFEST_FILENAME).write_text(json.dumps(broken), encoding="utf-8")
    response = client.get("/dental", headers=admin_headers)
    assert response.status_code == 503
    assert "broken" in response.json()["detail"]


def test_manifest_paths_cant_leave_the_folder(client, admin_headers, records_on_disk):
    escaping = {**MANIFEST, "records": [{**MANIFEST["records"][0], "file": "../secret.txt"}], "visits": []}
    (records_on_disk / MANIFEST_FILENAME).write_text(json.dumps(escaping), encoding="utf-8")
    assert client.get("/dental", headers=admin_headers).status_code == 503


@pytest.mark.parametrize("teeth", [["33"], ["0"], ["UR"], []])
def test_tooth_status_needs_real_tooth_numbers(client, admin_headers, records_on_disk, teeth):
    bad = {**MANIFEST, "tooth_status": [{"teeth": teeth, "status": "Crown"}]}
    (records_on_disk / MANIFEST_FILENAME).write_text(json.dumps(bad), encoding="utf-8")
    assert client.get("/dental", headers=admin_headers).status_code == 503


@pytest.mark.parametrize("key_record", ["nope", "registration"])
def test_key_records_must_be_shareable_records(client, admin_headers, records_on_disk, key_record):
    bad = {**MANIFEST, "overview": {**MANIFEST["overview"], "key_records": [key_record]}}
    (records_on_disk / MANIFEST_FILENAME).write_text(json.dumps(bad), encoding="utf-8")
    assert client.get("/dental", headers=admin_headers).status_code == 503

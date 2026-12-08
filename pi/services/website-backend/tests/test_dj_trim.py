"""
Trimming a set: the mp3 gets cut and the set's times move in with it, and who can do it.
"""

import json
import shutil
import subprocess
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from app.database import SessionLocal
from app.dj_waveform import waveform_path
from app.models import DjChatMessage, DjSet

from tests.test_dj_co_djs import headers_for, make_dj, make_set

# long enough to cut a bit off each end and still be over MIN_SET_DURATION_S
RECORDING_S = 180
STARTED_AT = datetime(2026, 3, 1, 20)

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="trimming needs ffmpeg")


def make_recording(path) -> None:
    """Writes RECORDING_S of a tone as an mp3, like the recorder would."""
    subprocess.run(
        ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"sine=frequency=440:duration={RECORDING_S}",
         "-c:a", "libmp3lame", "-b:a", "64k", str(path)],
        check=True,
    )


def recording_length_s(path) -> float:
    """How long an mp3 really is, by ffprobe."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout
    return float(json.loads(out)["format"]["duration"])


def make_recorded_set(tmp_path: Path, dj_id: int) -> tuple[int, Path]:
    """A finished set of dj_id's with a real RECORDING_S mp3. Returns its id and the mp3's path."""
    path = tmp_path / "set.mp3"
    make_recording(path)
    set_id = make_set(dj_id, str(path))
    with SessionLocal() as db:
        dj_set = db.get(DjSet, set_id)
        dj_set.ended_at = STARTED_AT + timedelta(seconds=RECORDING_S)
        dj_set.duration_s = RECORDING_S
        db.commit()
    return set_id, path


def test_trimming_cuts_the_mp3_and_moves_the_set_in(client, tmp_path):
    owner_id = make_dj("owner")
    set_id, path = make_recorded_set(tmp_path, owner_id)
    with SessionLocal() as db:
        # one in the part that's cut, one in the part that's kept
        db.add(DjChatMessage(nickname="early", content="too soon", room="owner", created_at=STARTED_AT + timedelta(seconds=5)))
        db.add(DjChatMessage(nickname="kept", content="yes", room="owner", created_at=STARTED_AT + timedelta(seconds=60)))
        db.commit()

    response = client.post(f"/dj/sets/{set_id}/trim", json={"start_s": 20, "end_s": 170}, headers=headers_for(client, "owner"))
    assert response.status_code == 200, response.text
    trimmed = response.json()
    assert trimmed["duration_s"] == 150
    assert datetime.fromisoformat(trimmed["started_at"]) == STARTED_AT + timedelta(seconds=20)
    assert datetime.fromisoformat(trimmed["ended_at"]) == STARTED_AT + timedelta(seconds=170)
    assert trimmed["size_bytes"] == path.stat().st_size
    assert abs(recording_length_s(path) - 150) < 1
    assert waveform_path(path).exists()

    chat = client.get(f"/dj/sets/{set_id}/chat").json()
    assert [message["nickname"] for message in chat] == ["kept"]


def test_only_its_dj_can_trim_and_only_to_something_sensible(client, tmp_path):
    owner_id = make_dj("owner")
    make_dj("someone")
    set_id, path = make_recorded_set(tmp_path, owner_id)
    size_before = path.stat().st_size

    assert client.post(f"/dj/sets/{set_id}/trim", json={"start_s": 10, "end_s": 170}).status_code in (401, 403)
    response = client.post(f"/dj/sets/{set_id}/trim", json={"start_s": 10, "end_s": 170}, headers=headers_for(client, "someone"))
    assert response.status_code == 403

    owner = headers_for(client, "owner")
    for start_s, end_s in ((0, RECORDING_S), (50, 40), (0, RECORDING_S + 10), (10, 60)):
        response = client.post(f"/dj/sets/{set_id}/trim", json={"start_s": start_s, "end_s": end_s}, headers=owner)
        assert response.status_code == 400, (start_s, end_s, response.text)
    assert path.stat().st_size == size_before

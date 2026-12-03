"""
Listening to a live set from earlier on: placing a moment in the recording, and following
the file as the recorder adds to it.
"""

import asyncio
from datetime import datetime
from pathlib import Path

from app import dj_rewind
from app.dj_rewind import (
    FALLBACK_BYTES_PER_S,
    MIN_RATE_SAMPLE_S,
    follow_recording,
    recording_bytes_per_s,
    recording_offset_bytes,
)
from app.dj_room import hash_key
from app.dj_stream import LiveStream, watcher

ROOM = "tracepoint"
SIZE_BYTES = 40_000 * 600
RECORDED_S = 600.0


def test_offset_is_in_proportion_to_the_time():
    assert recording_offset_bytes(150, SIZE_BYTES, RECORDED_S) == SIZE_BYTES // 4


def test_offset_before_the_start_is_the_top():
    assert recording_offset_bytes(-3, SIZE_BYTES, RECORDED_S) == 0


def test_offset_past_the_end_is_the_end():
    assert recording_offset_bytes(RECORDED_S + 60, SIZE_BYTES, RECORDED_S) == SIZE_BYTES


def test_too_little_recorded_starts_from_the_top():
    assert recording_offset_bytes(2, 1000, MIN_RATE_SAMPLE_S / 2) == 0


def test_rate_falls_back_until_theres_enough_to_measure():
    assert recording_bytes_per_s(1000, MIN_RATE_SAMPLE_S / 2) == FALLBACK_BYTES_PER_S
    assert recording_bytes_per_s(SIZE_BYTES, RECORDED_S) == SIZE_BYTES / RECORDED_S


async def read_all(chunks) -> bytes:
    """everything a follow yields, joined."""
    return b"".join([chunk async for chunk in chunks])


def test_follow_reads_from_the_offset_and_stops_once_recording_ends(tmp_path: Path):
    path = tmp_path / "set.mp3"
    path.write_bytes(b"0123456789")
    chunks = follow_recording(path, 4, bytes_per_s=1_000_000, still_recording=lambda: False)
    assert asyncio.run(read_all(chunks)) == b"456789"


def test_follow_keeps_up_with_the_recorder(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(dj_rewind, "FOLLOW_POLL_S", 0.01)
    path = tmp_path / "set.mp3"
    path.write_bytes(b"abc")
    recording = {"on": True}

    async def record_more() -> None:
        """the recorder adding a bit more, then stopping."""
        await asyncio.sleep(0.05)
        with open(path, "ab") as f:
            f.write(b"def")
        recording["on"] = False

    async def run() -> bytes:
        """follows while the recorder writes."""
        writer = asyncio.create_task(record_more())
        data = await read_all(follow_recording(path, 0, 1_000_000, lambda: recording["on"]))
        await writer
        return data

    assert asyncio.run(run()) == b"abcdef"


def test_going_back_before_the_recording_starts_says_to_listen_live(client, monkeypatch):
    stream = LiveStream(f"/{ROOM}", None, datetime(2026, 12, 1, 20, 0))
    monkeypatch.setattr(watcher, "streams", {ROOM: stream})

    response = client.get(
        "/dj/live", params={"room": ROOM, "listener": hash_key("alice-key"), "name": "alice", "avatar": 2, "at_s": 60}
    )

    assert response.status_code == 503
    assert "listen live" in response.json()["detail"]

"""
The stream watcher with several djs on air at once: each live mount gets its own stream
and room, and one going off air doesn't touch the others. See app/dj_stream.py.
"""

import asyncio

from app import dj_stream
from app.dj_stream import DjStreamWatcher, LiveStream, find_live_sources

TOMMY_MOUNT = "/tracepoint"
TYLER_MOUNT = "/live"
MOUNTS = {TOMMY_MOUNT: 2, TYLER_MOUNT: 1}


def icecast_source(mount: str, started: str = "2026-12-01T20:00:00+0000") -> dict:
    """one source as icecast's status json lists it."""
    return {"listenurl": f"http://localhost:8000{mount}", "stream_start_iso8601": started}


def icecast_status(*sources: dict) -> dict:
    """icecast's status json: no source key for none, an object for one, a list for several."""
    if not sources:
        return {"icestats": {}}
    return {"icestats": {"source": sources[0] if len(sources) == 1 else list(sources)}}


class FakeRecorder:
    """Stands in for LiveStream's ffmpeg, so a tick doesn't spawn anything."""

    async def start(self: LiveStream) -> None:
        """marks the stream recording without ffmpeg."""
        self._set_id = 1
        self._recorder = object()

    async def stop(self: LiveStream) -> None:
        """marks the stream stopped."""
        self._set_id = None
        self._recorder = None


def tick(watcher: DjStreamWatcher, monkeypatch, status: dict) -> None:
    """runs one poll against a made-up icecast status."""

    async def fetch(_client, mounts):
        return find_live_sources(status, mounts)

    monkeypatch.setattr(watcher, "_fetch_sources", fetch)
    asyncio.run(watcher._tick(None))


def make_watcher(monkeypatch) -> DjStreamWatcher:
    """a watcher whose mounts and recorders are faked."""
    monkeypatch.setattr(dj_stream, "known_mounts", lambda: MOUNTS)
    monkeypatch.setattr(LiveStream, "start_recording", FakeRecorder.start)
    monkeypatch.setattr(LiveStream, "stop_recording", FakeRecorder.stop)
    monkeypatch.setattr(LiveStream, "recorder_exited", property(lambda self: False))
    return DjStreamWatcher()


def test_unknown_mounts_are_ignored():
    status = icecast_status(icecast_source(TOMMY_MOUNT), icecast_source("/somebody-else"))

    assert list(find_live_sources(status, MOUNTS)) == [TOMMY_MOUNT]


def test_two_djs_on_air_get_a_room_each(monkeypatch):
    watcher = make_watcher(monkeypatch)

    tick(watcher, monkeypatch, icecast_status(icecast_source(TYLER_MOUNT), icecast_source(TOMMY_MOUNT)))

    assert set(watcher.streams) == {"live", "tracepoint"}
    assert watcher.stream("tracepoint").guest_id == MOUNTS[TOMMY_MOUNT]
    assert all(stream.recording for stream in watcher.streams.values())


def test_one_going_off_air_leaves_the_other(monkeypatch):
    watcher = make_watcher(monkeypatch)
    tick(watcher, monkeypatch, icecast_status(icecast_source(TYLER_MOUNT), icecast_source(TOMMY_MOUNT)))
    tommy = watcher.stream("tracepoint")

    tick(watcher, monkeypatch, icecast_status(icecast_source(TOMMY_MOUNT)))

    assert list(watcher.streams) == ["tracepoint"]
    # the same stream, so its room and listeners carried on
    assert watcher.stream("tracepoint") is tommy

    tick(watcher, monkeypatch, icecast_status())
    assert not watcher.live

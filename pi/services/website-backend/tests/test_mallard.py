"""Mallard watcher: the first count is a baseline, rises celebrate once, and the wav lines up."""

import array
import asyncio
import io
import wave

import pytest
from app import mallard

START_MS = 1_000_000_000
AGENT_PLAYS = []


@pytest.fixture(autouse=True)
def fresh_watcher(monkeypatch):
    """Gives each test its own watcher, a fixed clock and a pretend speaker agent."""
    AGENT_PLAYS.clear()

    async def pretend_play(owner, clip, load_wav):
        AGENT_PLAYS.append((owner, load_wav()))

    clock = {"ms": START_MS}
    monkeypatch.setattr(mallard, "now_ms", lambda: clock["ms"])
    monkeypatch.setattr(mallard, "play_clip", pretend_play)
    watcher = mallard.MallardWatcher()
    monkeypatch.setattr(mallard, "watcher", watcher)
    monkeypatch.setattr("app.routers.mallard.watcher", watcher)
    return watcher, clock


def observe_all(watcher, *counts):
    """Feeds the watcher counts in order and waits for any quacks they started."""

    async def feed():
        for count in counts:
            await watcher.observe(count)
        for task in list(watcher._play_tasks):
            await task

    asyncio.run(feed())


def test_first_count_is_just_the_baseline(fresh_watcher):
    watcher, _ = fresh_watcher
    observe_all(watcher, 990)
    assert watcher.state()["count"] == 990
    assert watcher.state()["celebration"] is None
    assert AGENT_PLAYS == []


def test_a_rise_celebrates_and_quacks_once_per_mallard(fresh_watcher):
    watcher, _ = fresh_watcher
    observe_all(watcher, 990, 993)
    celebration = watcher.state()["celebration"]
    assert (celebration["from_count"], celebration["to_count"], celebration["quacks"]) == (990, 993, 3)
    assert celebration["start_ms"] == START_MS + mallard.LEAD_IN_MS
    assert len(AGENT_PLAYS) == 1


def test_big_jumps_cap_the_quacks_but_not_the_count(fresh_watcher):
    watcher, _ = fresh_watcher
    observe_all(watcher, 100, 500)
    celebration = watcher.state()["celebration"]
    assert celebration["quacks"] == mallard.MAX_QUACKS
    assert celebration["to_count"] == 500


def test_rises_during_a_celebration_wait_for_it_to_end(fresh_watcher):
    watcher, clock = fresh_watcher
    observe_all(watcher, 10, 11)
    first = watcher.state()["celebration"]
    observe_all(watcher, 12)
    assert watcher.state()["celebration"] == first
    clock["ms"] = first["end_ms"]
    observe_all(watcher, 12)
    second = watcher.state()["celebration"]
    assert (second["from_count"], second["to_count"]) == (11, 12)


def test_a_drop_moves_the_baseline_without_quacking(fresh_watcher):
    watcher, _ = fresh_watcher
    observe_all(watcher, 50, 40, 41)
    assert watcher.state()["celebration"]["from_count"] == 40


def test_the_wav_has_the_lead_in_then_one_quack_per_interval():
    quack = mallard.QUACK_PATH.read_bytes()
    with wave.open(io.BytesIO(mallard.build_quacks_wav(quack, 4))) as built:
        seconds = built.getnframes() / built.getframerate()
    expected_s = (mallard.LEAD_IN_MS + 4 * mallard.QUACK_INTERVAL_MS) / mallard.MS_PER_S
    assert seconds == pytest.approx(expected_s, abs=0.001)


def test_endpoint_is_502_until_the_count_is_known(client):
    assert client.get("/mallard-count").status_code == 502


def test_endpoint_answers_with_the_count(client, fresh_watcher):
    watcher, _ = fresh_watcher
    observe_all(watcher, 990)
    body = client.get("/mallard-count").json()
    assert body["count"] == 990
    assert body["version"] == 1


def test_long_poll_answers_straight_away_when_behind(client, fresh_watcher):
    watcher, _ = fresh_watcher
    observe_all(watcher, 990)
    assert client.get("/mallard-count", params={"after": 0}).json()["version"] == 1


def test_fetch_count_reads_the_counter(monkeypatch):
    class FakeResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {"count": 7}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def get(self, url):
            return FakeResponse()

    monkeypatch.setattr("app.mallard.httpx.AsyncClient", FakeClient)
    assert asyncio.run(mallard.fetch_count()) == 7


def test_the_shipped_quack_isnt_silent():
    """The real asset has sound in it and fits in one quack interval (a bad ffmpeg cut once shipped silence)."""
    with wave.open(str(mallard.QUACK_PATH)) as quack:
        params = quack.getparams()
        samples = array.array("h", quack.readframes(params.nframes))
    assert params.sampwidth == 2
    assert params.nframes / params.framerate * mallard.MS_PER_S < mallard.QUACK_INTERVAL_MS
    assert max(abs(sample) for sample in samples) > 0

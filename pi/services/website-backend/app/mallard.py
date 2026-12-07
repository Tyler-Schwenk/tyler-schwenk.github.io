"""
The mallard count, watched: every time it goes up, the house quacks.

The count lives on api.traderoutes.cards (no CORS headers, so browsers can't read it
themselves). This polls it every MALLARD_POLL_INTERVAL_S and keeps the latest. When it goes
up it starts a "celebration": the big speakers quack once per new mallard (up to MAX_QUACKS),
and the display's long-poll hears about it, takes over to the mallard counter and ticks the
number up in time with the quacks, then goes back to what it was showing.

Timing: a celebration starts LEAD_IN_MS after it's announced, to give the display time to
switch. The wav sent to the speaker agent has that lead-in baked in as silence, then one
quack every QUACK_INTERVAL_MS, so quack i lands at start_ms + i * quack_interval_ms on
both the speakers and the screen.

It lives in memory only (one uvicorn worker). The first count after a restart is just the
baseline, so a restart never quacks. See pi/docs/services/mallard-quacks.md.
"""

import asyncio
import io
import logging
import time
import wave
from pathlib import Path

import httpx
from app.speaker_agent import SpeakersBusyError, SpeakerUnavailableError, clip_id, play_clip

logger = logging.getLogger(__name__)

COUNT_API_URL = "https://api.traderoutes.cards/api/mallard-counter/count/"
REQUEST_TIMEOUT_S = 10
# how often to check the count. one small request every 10 s is gentle on their api and
# means a new mallard quacks within about 10 s
MALLARD_POLL_INTERVAL_S = 10

# how long a long-poll waits for a change before answering with nothing new, so no request
# sits open long enough for cloudflare's tunnel to drop it (100 s)
LONG_POLL_TIMEOUT_S = 25

# the celebration's timeline
LEAD_IN_MS = 2500
QUACK_INTERVAL_MS = 600
HOLD_AFTER_MS = 4000
# a big jump (the watcher was down, or a counting spree) quacks this many times at most;
# the number still counts all the way up
MAX_QUACKS = 25

SPEAKER_OWNER = "mallard"
QUACK_PATH = Path(__file__).parent / "assets" / "mallard_quack.wav"

MS_PER_S = 1000


def now_ms() -> int:
    """Wall-clock time in epoch ms."""
    return int(time.time() * MS_PER_S)


def build_quacks_wav(quack: bytes, quacks: int) -> bytes:
    """
    The celebration's sound: LEAD_IN_MS of silence, then a quack every QUACK_INTERVAL_MS.

    Args:
        quack: One quack, a wav shorter than QUACK_INTERVAL_MS.
        quacks: How many.

    Returns:
        bytes: A wav in the quack's own format.
    """
    with wave.open(io.BytesIO(quack)) as source:
        params = source.getparams()
        quack_frames = source.readframes(params.nframes)
    frame_bytes = params.sampwidth * params.nchannels
    frames_per_ms = params.framerate / MS_PER_S
    interval_bytes = round(QUACK_INTERVAL_MS * frames_per_ms) * frame_bytes
    lead_in = bytes(round(LEAD_IN_MS * frames_per_ms) * frame_bytes)
    one_step = quack_frames[:interval_bytes].ljust(interval_bytes, b"\x00")

    out = io.BytesIO()
    with wave.open(out, "wb") as target:
        target.setparams(params)
        target.writeframes(lead_in + one_step * quacks)
    return out.getvalue()


async def fetch_count() -> int:
    """
    Reads the current count from the counter's api.

    Returns:
        int: The count.

    Raises:
        httpx.HTTPError: The api couldn't be reached or answered with an error.
        KeyError, ValueError, TypeError: It answered with something that isn't a count.
    """
    async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_S) as client:
        response = await client.get(COUNT_API_URL)
        response.raise_for_status()
        return int(response.json()["count"])


class MallardWatcher:
    """Polls the count, starts celebrations when it goes up, and wakes long-polls on changes."""

    def __init__(self) -> None:
        """Nothing known yet: the first count is the baseline."""
        self._count: int | None = None
        # the count the last celebration ended at (or the baseline); new mallards are past it
        self._announced: int | None = None
        self._celebration: dict | None = None
        self._version = 0
        self._changed = asyncio.Condition()
        self._wavs: dict[int, tuple[str, bytes]] = {}
        self._play_tasks: set[asyncio.Task] = set()

    def state(self) -> dict:
        """
        What the display needs.

        Returns:
            dict: `{"version", "now_ms", "count", "celebration"}`. count is None until the
                first successful poll; celebration is the current or last one (MallardCelebration),
                or None.
        """
        return {"version": self._version, "now_ms": now_ms(), "count": self._count, "celebration": self._celebration}

    async def wait_for_change(self, after: int, timeout_s: float = LONG_POLL_TIMEOUT_S) -> dict:
        """
        Waits until the state's version passes `after`, or the timeout.

        Args:
            after: The version the caller already has.
            timeout_s: How long to hold the request.

        Returns:
            dict: The state, changed or not.
        """
        async with self._changed:
            try:
                await asyncio.wait_for(self._changed.wait_for(lambda: self._version != after), timeout_s)
            except TimeoutError:
                pass
            return self.state()

    async def observe(self, count: int) -> None:
        """
        Takes in a freshly polled count, starting a celebration if it went up.

        A rise while a celebration is still running waits for the next poll after it ends,
        so they never overlap. A drop (the counter was corrected) just moves the baseline.

        Args:
            count: The count just read.

        Side effects:
            May start quacks on the big speakers.
        """
        at_ms = now_ms()
        changed = count != self._count
        self._count = count
        if self._announced is None or count < self._announced:
            self._announced = count
        elif count > self._announced and not self._celebrating(at_ms):
            self._start_celebration(self._announced, count, at_ms)
            self._announced = count
            changed = True
        if changed:
            await self._bump()

    def _celebrating(self, at_ms: int) -> bool:
        """
        Whether a celebration is still on screen.

        Args:
            at_ms: Now, epoch ms.

        Returns:
            bool: True until the current one's end_ms.
        """
        return self._celebration is not None and at_ms < self._celebration["end_ms"]

    def _start_celebration(self, from_count: int, to_count: int, at_ms: int) -> None:
        """
        Sets up a celebration and starts its quacks.

        Args:
            from_count: The count before.
            to_count: The count now.
            at_ms: Now, epoch ms.

        Side effects:
            Starts a background task that plays the quacks.
        """
        quacks = min(to_count - from_count, MAX_QUACKS)
        start_ms = at_ms + LEAD_IN_MS
        self._celebration = {
            "id": at_ms,
            "from_count": from_count,
            "to_count": to_count,
            "quacks": quacks,
            "start_ms": start_ms,
            "quack_interval_ms": QUACK_INTERVAL_MS,
            "end_ms": start_ms + quacks * QUACK_INTERVAL_MS + HOLD_AFTER_MS,
        }
        logger.info("mallards: %d -> %d, quacking %d times", from_count, to_count, quacks)
        task = asyncio.create_task(self._play(quacks))
        # keep a reference so the task isn't garbage collected mid-request
        self._play_tasks.add(task)
        task.add_done_callback(self._play_tasks.discard)

    async def _play(self, quacks: int) -> None:
        """
        Plays the quacks. A busy or unreachable speaker is logged and the display celebrates
        silently, since a missed quack isn't worth more than that.

        Args:
            quacks: How many.
        """
        try:
            clip, wav = await asyncio.to_thread(self._quacks_clip, quacks)
            await play_clip(SPEAKER_OWNER, clip, lambda: wav)
        except SpeakersBusyError as exc:
            logger.info("mallards: speakers busy, celebrating without sound: %s", exc)
        except (SpeakerUnavailableError, OSError, wave.Error) as exc:
            logger.warning("mallards: couldn't quack: %s", exc)

    def _quacks_clip(self, quacks: int) -> tuple[str, bytes]:
        """
        The wav for this many quacks, built once per count.

        Args:
            quacks: How many.

        Returns:
            tuple[str, bytes]: Its clip id and the wav.

        Raises:
            OSError: The quack sample is missing.
        """
        if quacks not in self._wavs:
            wav = build_quacks_wav(QUACK_PATH.read_bytes(), quacks)
            self._wavs[quacks] = (clip_id(wav), wav)
        return self._wavs[quacks]

    async def _bump(self) -> None:
        """Moves the version on and wakes every waiting long-poll."""
        async with self._changed:
            self._version += 1
            self._changed.notify_all()

    async def run(self) -> None:
        """Polls the count forever. A failed poll is logged and the last count kept."""
        while True:
            try:
                await self.observe(await fetch_count())
            except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
                logger.warning("mallards: couldn't read the count from %s: %r", COUNT_API_URL, exc)
            await asyncio.sleep(MALLARD_POLL_INTERVAL_S)


watcher = MallardWatcher()

"""
Listening to a live set from earlier on: its recording, read from that point and followed
as it grows.

The recorder (app/dj_stream.py) writes each live set to an mp3 on the ssd as it streams,
so listening from a few minutes back is reading that file from the right spot and carrying
on as ffmpeg adds to it, like `tail -f`. It ends once the set's over and the file's been read
to its end. It goes out at a steady pace (a bit faster than real time, after a head start
for the browser's buffer), so jumping back an hour doesn't push the whole hour through the
pi's upload at once.

Where a moment is in the file is worked out from how big the file is and how long it's
been recording, so it works whatever bitrate a dj set butt to. mp3 is a run of small
frames and players find the next one wherever they start reading, so landing mid-frame
is fine (icecast does the same to everyone who tunes in).
"""

import asyncio
import time
from collections.abc import AsyncIterator, Callable
from pathlib import Path

import anyio
from app.file_streaming import STREAM_CHUNK_SIZE_BYTES

# under this much recorded, size over time is too rough to place a moment by, so it starts
# from the top (which is at most this far back anyway)
MIN_RATE_SAMPLE_S = 5.0
# the pace to send at before the rate's known: butt's usual 320 kbps
FALLBACK_BYTES_PER_S = 320_000 / 8
# sent this much faster than real time, so a rate that's a little off never starves the player
PACE_FACTOR = 1.25
# how far ahead of real time it starts, so the browser buffers up and starts quickly
HEAD_START_S = 10.0
# how often to look for more once it's caught up with the recorder
FOLLOW_POLL_S = 0.5


def recording_offset_bytes(at_s: float, size_bytes: int, recorded_s: float) -> int:
    """
    Where a moment of the recording is in its file.

    Args:
        at_s: Seconds into the recording.
        size_bytes: How big the file is right now.
        recorded_s: How long it's been recording.

    Returns:
        int: The byte to start reading at: 0 before the rate's known (MIN_RATE_SAMPLE_S) or
            for a moment before the start, the end of the file for one past it.
    """
    if recorded_s < MIN_RATE_SAMPLE_S or at_s <= 0:
        return 0
    return int(size_bytes * min(at_s, recorded_s) / recorded_s)


def recording_bytes_per_s(size_bytes: int, recorded_s: float) -> float:
    """
    How fast the recording grows, to pace sending it by.

    Args:
        size_bytes: How big the file is right now.
        recorded_s: How long it's been recording.

    Returns:
        float: Bytes per second, FALLBACK_BYTES_PER_S until there's enough to measure.
    """
    if recorded_s < MIN_RATE_SAMPLE_S or size_bytes <= 0:
        return FALLBACK_BYTES_PER_S
    return size_bytes / recorded_s


async def follow_recording(
    path: Path,
    start_byte: int,
    bytes_per_s: float,
    still_recording: Callable[[], bool],
) -> AsyncIterator[bytes]:
    """
    Reads a recording from a byte on, keeping up with it as it grows, paced to just over
    real time.

    Args:
        path: The mp3 being recorded.
        start_byte: Where to start (recording_offset_bytes).
        bytes_per_s: How fast it plays (recording_bytes_per_s), for the pace.
        still_recording: Whether the recorder's still adding to it. Once it isn't, this
            reads what's left and stops.

    Yields:
        bytes: Up to STREAM_CHUNK_SIZE_BYTES at a time.
    """
    pace_bytes_per_s = bytes_per_s * PACE_FACTOR
    head_start_bytes = bytes_per_s * HEAD_START_S
    started = time.monotonic()
    sent = 0
    async with await anyio.open_file(path, "rb") as f:
        await f.seek(start_byte)
        while True:
            allowed = head_start_bytes + pace_bytes_per_s * (time.monotonic() - started)
            if sent >= allowed:
                await asyncio.sleep((sent - allowed) / pace_bytes_per_s)
                continue
            # asked before reading, so whatever the recorder wrote before stopping gets read
            recording = still_recording()
            data = await f.read(STREAM_CHUNK_SIZE_BYTES)
            if data:
                sent += len(data)
                yield data
            elif recording:
                await asyncio.sleep(FOLLOW_POLL_S)
            else:
                return

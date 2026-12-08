"""
Trimming a recorded dj set: cutting off its start and/or end, for good.

ffmpeg copies the part that's kept (-c copy, no re-encode, so it's quick and loses
nothing) to a temp file next to the mp3, which then replaces it. The set's started_at and
ended_at move in to match, so its chat and the people in its room still line up with the
audio (they're matched by time, see routers/dj.py), and anything said in the cut parts
drops out of the replay. The router does the db side; this is just the file.
"""

import asyncio
import os
from pathlib import Path

TRIM_TEMP_SUFFIX = ".trimming.mp3"


class TrimError(Exception):
    """ffmpeg couldn't cut the set's mp3, so it's left as it was."""


async def cut_recording(audio_path: Path, start_s: float, end_s: float) -> int:
    """
    Cuts a set's mp3 down to start_s..end_s, in place.

    Args:
        audio_path: The set's mp3.
        start_s: Where the kept part starts, seconds into the recording.
        end_s: Where it ends.

    Returns:
        int: The new file's size in bytes.

    Raises:
        TrimError: ffmpeg failed or wrote nothing. The original's untouched then.

    Side effects:
        Replaces the mp3. A half-written temp file is removed on failure.
    """
    temp_path = audio_path.with_suffix(TRIM_TEMP_SUFFIX)
    # -ss/-to after -i: reads up to the cut and drops packets before it, frame accurate with -c copy
    process = await asyncio.create_subprocess_exec(
        "ffmpeg", "-nostdin", "-loglevel", "error", "-y",
        "-i", str(audio_path),
        "-ss", f"{start_s:.3f}", "-to", f"{end_s:.3f}",
        "-map", "0:a", "-c", "copy", "-f", "mp3", str(temp_path),
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await process.communicate()
    size_bytes = temp_path.stat().st_size if temp_path.exists() else 0
    if process.returncode != 0 or size_bytes == 0:
        temp_path.unlink(missing_ok=True)
        detail = stderr.decode(errors="replace").strip() or "it wrote nothing"
        raise TrimError(f"ffmpeg couldn't cut {audio_path.name} (exit {process.returncode}): {detail}")
    os.replace(temp_path, audio_path)
    return size_bytes

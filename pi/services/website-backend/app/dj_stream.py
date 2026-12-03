"""
The live dj streams: watches icecast, records each session, and counts who's listening.

butt on a dj's laptop sends to icecast (pi/services/dj-stream): Tyler to DJ_STREAM_MOUNT,
every other dj to their own mount. Icecast takes a few sources at once, so several djs can
be on air together, each in their own live room. This polls icecast's status every few
seconds. When a known mount goes live it gets a LiveStream: ffmpeg copies the stream into
an mp3 under DJ_SETS_DIR, and a dj_sets row goes in (with its room, and a dj_set_guests row
saying whose it is: the mount's dj, or for /live Tyler's own dj profile, once he has one).
When the source goes away, ffmpeg sees the stream end (or gets stopped), the row gets its
end time, length and size, and the stream's dropped. Sessions shorter than
MIN_SET_DURATION_S, like a bump of the mixer tripping butt's auto start, get thrown away.
While a set records, its live meter (app/dj_live_meter.py) measures its loudness for the
site's live trace, and its live room (app/dj_room.py) holds who's in.

A stream's room name is its mount without the slash ("live", "tracepoint"): the site's
live room for it is /opium-den/live/room?room=<name>, and its chat, visits and set carry it.

There's one watcher per process (`watcher`), started from main.py's lifespan. The server
runs a single uvicorn worker, so that's one recorder per mount. See
pi/docs/services/dj-stream.md.
"""

import asyncio
import logging
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlparse

import httpx
from app.config import settings
from app.database import SessionLocal
from app.dj_live_meter import LiveMeter
from app.dj_room import LiveRoom
from app.dj_waveform import prepare_waveform
from app.image_utils import delete_photo_files
from app.kiln_firings import utc_now_naive
from app.models import DjGuest, DjSet, DjSetGuest, DjSetImage
from app.schemas import DjLiveStream
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

# how often icecast gets asked who's on air. sets the lag between butt connecting and the
# site showing live, and between it dropping and the recording ending
POLL_INTERVAL_S = 3.0
STATUS_TIMEOUT_S = 2.0
# shorter than this and it was a test or an accidental auto start, not a set
MIN_SET_DURATION_S = 120
# ffmpeg finishes the file within a second of SIGTERM; past this it gets killed
FFMPEG_STOP_TIMEOUT_S = 10.0
ICECAST_STATUS_PATH = "/status-json.xsl"
ICECAST_START_TIME_FORMAT = "%Y-%m-%dT%H:%M:%S%z"
# a set's mp3 is its start time then its room, so two rooms starting the same second don't collide
SET_FILENAME_TIME_FORMAT = "%Y-%m-%d_%H-%M-%S"
SET_FILENAME_SUFFIX = ".mp3"
# cover images sit next to the recordings, so they're on the same ssd and mount
SET_IMAGES_SUBDIR = "images"
# a meter that died mid-set is started again, but no more often than this, so one that
# can't run doesn't respawn every poll
METER_RETRY_S = 30.0

# finished sets' waveform analyses, held so they aren't garbage collected mid-run
_waveform_tasks: set[asyncio.Task] = set()


@dataclass(frozen=True)
class Recording:
    """
    The set a live stream's recording right now, for listening to it from earlier on
    (app/dj_rewind.py).

    Attributes:
        set_id: Its dj_sets row.
        path: The mp3 ffmpeg's writing.
        started_at: When ffmpeg started on it (naive UTC), where the file's 0 s is.
    """

    set_id: int
    path: Path
    started_at: datetime


def guest_mount_path(mount: str) -> str:
    """
    A guest's mount as icecast names it.

    Args:
        mount: The mount as a DjGuest stores it, like "tracepoint".

    Returns:
        str: Like "/tracepoint".
    """
    return f"/{mount}"


def room_name(mount_path: str) -> str:
    """
    A live stream's room name: its mount without the slash.

    Args:
        mount_path: Like "/tracepoint".

    Returns:
        str: Like "tracepoint".
    """
    return mount_path.lstrip("/")


def known_mounts() -> dict[str, int | None]:
    """
    Every mount whose stream counts as a set: /live (Tyler's), and each other active dj's.

    Returns:
        dict[str, int | None]: Mount path (like "/live") to its dj's id. /live is Tyler's
            dj profile (the one linked to the admin account), None until he has one.
    """
    with SessionLocal() as db:
        djs = db.query(DjGuest.mount, DjGuest.id, DjGuest.user_id).filter(DjGuest.is_active.is_(True)).all()
    mounts: dict[str, int | None] = {guest_mount_path(mount): dj_id for mount, dj_id, user_id in djs if user_id is None}
    admin_dj_ids = [dj_id for _mount, dj_id, user_id in djs if user_id is not None]
    mounts[settings.DJ_STREAM_MOUNT] = admin_dj_ids[0] if admin_dj_ids else None
    return mounts


def source_mount(source: dict) -> str:
    """
    Which mount a source in icecast's status is on.

    Args:
        source: A source entry from icecast's status.

    Returns:
        str: Its path, like "/live", or "" if icecast didn't say.
    """
    return urlparse(str(source.get("listenurl", ""))).path


def find_live_sources(icecast_status: dict, mounts: dict[str, int | None]) -> dict[str, dict]:
    """
    Picks out every one of our mounts that's on air from icecast's status json. Anything
    on a mount we don't know is ignored.

    Icecast leaves `source` out when nothing's connected, gives an object for one
    source, and a list for several.

    Args:
        icecast_status: The parsed body of /status-json.xsl.
        mounts: The mounts that count (known_mounts).

    Returns:
        dict[str, dict]: Mount path to its source entry. Empty when none of them are on air.
    """
    sources = icecast_status.get("icestats", {}).get("source")
    if sources is None:
        return {}
    if isinstance(sources, dict):
        sources = [sources]
    return {source_mount(source): source for source in sources if source_mount(source) in mounts}


def parse_stream_start(source: dict) -> datetime | None:
    """
    When butt connected, as naive UTC like every other time in the database.

    Args:
        source: A source entry from icecast's status.

    Returns:
        The start time, or None if icecast didn't give a readable one.
    """
    raw = source.get("stream_start_iso8601")
    if not raw:
        return None
    try:
        started = datetime.strptime(raw, ICECAST_START_TIME_FORMAT)
    except ValueError:
        logger.warning(f"dj stream: couldn't read icecast's start time {raw!r}, leaving it blank")
        return None
    return started.astimezone(UTC).replace(tzinfo=None)


def set_images_dir() -> Path:
    """
    Where sets' cover images are kept, a folder per set.

    Returns:
        Path: DJ_SETS_DIR/images.
    """
    return Path(settings.DJ_SETS_DIR) / SET_IMAGES_SUBDIR


def delete_set_image_files(image: DjSetImage | None) -> None:
    """
    Removes a cover image's files from disk. The caller deletes (or replaces) the row.

    Args:
        image: The image, or None when the set hasn't got one (then this does nothing).
    """
    if image is not None:
        delete_photo_files(set_images_dir(), image.file_path, image.thumbnail_path)


def finalize_set(db: Session, dj_set: DjSet, ended_at: datetime) -> bool:
    """
    Finishes a set's row once its recording has stopped, or throws it away if it's too short.

    Args:
        db: Database session. Committed here.
        dj_set: The set that was recording.
        ended_at: When the recording stopped (naive UTC).

    Returns:
        bool: True if the set was kept, False if it was thrown away.

    Side effects:
        Deletes the row, its mp3 and any cover image for a too-short or empty recording.
    """
    path = Path(dj_set.file_path)
    duration_s = int((ended_at - dj_set.started_at).total_seconds())
    size_bytes = path.stat().st_size if path.exists() else 0

    if duration_s < MIN_SET_DURATION_S or size_bytes == 0:
        path.unlink(missing_ok=True)
        delete_set_image_files(dj_set.image)
        db.delete(dj_set)
        db.commit()
        logger.info(f"dj stream: discarded {path.name}, only {duration_s} s / {size_bytes} bytes")
        return False

    dj_set.ended_at = ended_at
    dj_set.duration_s = duration_s
    dj_set.size_bytes = size_bytes
    db.commit()
    logger.info(f"dj stream: saved {path.name}, {duration_s} s, {size_bytes} bytes")
    return True


def finish_interrupted_sets() -> None:
    """
    Finishes sets that were still recording when the backend last stopped.

    ffmpeg dies with the container, so the file just ends wherever it got to. Its
    last-modified time is when that was.

    Side effects:
        Updates or deletes dj_sets rows (and too-short files).
    """
    with SessionLocal() as db:
        interrupted = db.query(DjSet).filter(DjSet.ended_at.is_(None)).all()
        for dj_set in interrupted:
            path = Path(dj_set.file_path)
            if path.exists():
                ended_at = datetime.fromtimestamp(path.stat().st_mtime, UTC).replace(tzinfo=None)
            else:
                ended_at = dj_set.started_at
            logger.info(f"dj stream: finishing {path.name}, cut off by a backend restart")
            finalize_set(db, dj_set, ended_at)


async def log_ffmpeg_output(process: asyncio.subprocess.Process, set_name: str) -> None:
    """
    Logs what ffmpeg prints, and keeps its stderr pipe from filling up and stalling it.

    Info, not warning: every set ends with ffmpeg complaining the stream "ends
    prematurely", since a live stream has no length. That's the normal way out.

    Args:
        process: The recording ffmpeg.
        set_name: The mp3's filename, so the log says which recording.
    """
    if process.stderr is None:
        return
    async for line in process.stderr:
        logger.info(f"dj stream: ffmpeg ({set_name}): {line.decode(errors='replace').rstrip()}")


class LiveStream:
    """
    One mount on air, and everything that goes with it: its recording, its live meter,
    its live room and its listener count. Made when the mount goes live, dropped when it
    goes off air.

    Attributes:
        mount: Its mount path, like "/tracepoint".
        room: Its room name, the mount without the slash.
        guest_id: Its dj (the mount's, or Tyler's profile for /live), None without one.
        started_at: When butt connected (naive UTC), None if icecast didn't say.
        listeners: How many people the public relay (/dj/live) is serving it to.
        meter: The live set's loudness, for /dj/live/trace.
        people: Who's in its live room.
    """

    def __init__(self, mount: str, guest_id: int | None, started_at: datetime | None) -> None:
        """
        A stream that's just been seen on air, not recording yet.

        Args:
            mount: Its mount path.
            guest_id: Its dj's id, or None.
            started_at: When butt connected, or None.
        """
        self.mount = mount
        self.room = room_name(mount)
        self.guest_id = guest_id
        self.started_at = started_at
        self.listeners = 0
        self.meter = LiveMeter()
        self.people = LiveRoom()
        self._recorder: asyncio.subprocess.Process | None = None
        self._recorder_output: asyncio.Task | None = None
        self._set_id: int | None = None
        self._recording: Recording | None = None

    def stream_url(self) -> str:
        """
        Where the mount is on the docker network.

        Returns:
            str: Like http://dj-stream-icecast:8000/tracepoint.
        """
        return f"{settings.ICECAST_URL}{self.mount}"

    @property
    def recording(self) -> bool:
        """whether ffmpeg's been started on it (it may have exited since; the next poll finishes it)."""
        return self._recorder is not None

    @property
    def recorder_exited(self) -> bool:
        """whether its ffmpeg has stopped on its own, which it does when icecast ends the stream."""
        return self._recorder is not None and self._recorder.returncode is not None

    @property
    def recording_set_id(self) -> int | None:
        """the dj_sets row being recorded right now, None when nothing is."""
        return self._set_id if self._recorder is not None else None

    @property
    def current_recording(self) -> Recording | None:
        """the set being recorded right now and its file, None when nothing is."""
        return self._recording if self._recorder is not None else None

    def status(self) -> DjLiveStream:
        """
        What /dj/status reports for it, less the cover image and dj (the router looks those up).

        Returns:
            DjLiveStream: its room, since when, how many are listening, and the set being recorded.
        """
        return DjLiveStream(
            room=self.room,
            started_at=self.started_at,
            listeners=self.listeners,
            set_id=self.recording_set_id,
        )

    async def restart_meter_if_down(self) -> None:
        """
        Starts the live meter again if it's died mid-set, at most every METER_RETRY_S.

        Side effects:
            May spawn the meter's ffmpeg.
        """
        if self.meter.running or not self.meter.in_set:
            return
        last = self.meter.last_started
        if last is not None and time.monotonic() - last < METER_RETRY_S:
            return
        logger.info(f"dj stream: {self.mount}'s live meter stopped mid-set, starting it again")
        await self.meter.start(self.stream_url())

    async def start_recording(self) -> None:
        """
        Starts ffmpeg copying the stream to a new mp3, and adds its dj_sets row (and its
        dj_set_guests row, when it has a dj).

        Side effects:
            Spawns ffmpeg, creates a file under DJ_SETS_DIR, inserts the rows, starts the meter.
        """
        started_at = utc_now_naive()
        path = Path(settings.DJ_SETS_DIR) / f"{started_at.strftime(SET_FILENAME_TIME_FORMAT)}_{self.room}{SET_FILENAME_SUFFIX}"
        try:
            process = await asyncio.create_subprocess_exec(
                "ffmpeg", "-nostdin", "-loglevel", "error", "-n",
                "-i", self.stream_url(),
                # straight copy: the stream is already mp3, so no re-encode and next to no cpu
                "-c", "copy", "-f", "mp3", str(path),
                stdin=asyncio.subprocess.DEVNULL,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.PIPE,
            )
        except OSError as err:
            logger.error(f"dj stream: couldn't start ffmpeg to record {path.name} ({err}). is ffmpeg in the image?")
            return

        with SessionLocal() as db:
            dj_set = DjSet(started_at=started_at, file_path=str(path), room=self.room)
            if self.guest_id is not None:
                dj_set.guest_link = DjSetGuest(guest_id=self.guest_id)
            db.add(dj_set)
            db.commit()
            self._set_id = dj_set.id
            self._recording = Recording(set_id=dj_set.id, path=path, started_at=started_at)

        self._recorder = process
        self._recorder_output = asyncio.create_task(log_ffmpeg_output(process, path.name))
        logger.info(f"dj stream: {self.mount} is live, recording to {path.name}")
        self.meter.begin_set()
        await self.meter.start(self.stream_url())

    async def stop_recording(self) -> None:
        """
        Stops ffmpeg (it finishes the file on SIGTERM) and finishes the set.

        Does nothing when nothing's recording.
        """
        process = self._recorder
        if process is None:
            return
        if process.returncode is None:
            process.terminate()
            try:
                await asyncio.wait_for(process.wait(), FFMPEG_STOP_TIMEOUT_S)
            except TimeoutError:
                logger.warning(f"dj stream: ffmpeg didn't stop within {FFMPEG_STOP_TIMEOUT_S} s, killing it")
                process.kill()
                await process.wait()
        await self.finish_recording()

    async def finish_recording(self) -> None:
        """
        Wraps up after ffmpeg has exited: saves or discards the set and clears the recorder.

        Side effects:
            Stops the live meter and drops its trace, empties the live room, updates or
            deletes the dj_sets row (and the file, if discarded), and starts working out a
            kept set's waveform in the background.
        """
        await self.meter.stop()
        self.meter.end_set()
        self.people.clear()
        set_id = self._set_id
        if self._recorder_output is not None:
            await self._recorder_output
        self._recorder = None
        self._recorder_output = None
        self._set_id = None
        self._recording = None
        if set_id is None:
            return

        with SessionLocal() as db:
            dj_set = db.get(DjSet, set_id)
            if dj_set is None:
                logger.warning(f"dj stream: set {set_id} vanished while recording, nothing to finish")
                return
            if not finalize_set(db, dj_set, utc_now_naive()):
                return
            audio_path, duration_s = Path(dj_set.file_path), dj_set.duration_s
        # in the background: polling (and spotting the next set) shouldn't wait on ffmpeg
        task = asyncio.create_task(prepare_waveform(audio_path, duration_s))
        _waveform_tasks.add(task)
        task.add_done_callback(_waveform_tasks.discard)


class DjStreamWatcher:
    """
    Keeps track of which mounts are on air, and records each while it is.

    Attributes:
        streams: Each live stream by room name, in the order they went live.
    """

    def __init__(self) -> None:
        """Starts with nobody on air."""
        self.streams: dict[str, LiveStream] = {}
        self._icecast_unreachable = False

    @property
    def live(self) -> bool:
        """whether anyone's on air."""
        return bool(self.streams)

    @property
    def listeners(self) -> int:
        """how many people the public relay is serving, every room together."""
        return sum(stream.listeners for stream in self.streams.values())

    def stream(self, room: str) -> LiveStream | None:
        """
        One room's live stream.

        Args:
            room: The room name, like "tracepoint".

        Returns:
            LiveStream | None: The stream, or None when that room's off air.
        """
        return self.streams.get(room)

    async def run(self) -> None:
        """
        Polls icecast until cancelled (on shutdown), then finishes any recordings in progress.

        Side effects:
            Starts and stops ffmpeg, writes dj_sets rows and files under DJ_SETS_DIR.
        """
        Path(settings.DJ_SETS_DIR).mkdir(parents=True, exist_ok=True)
        finish_interrupted_sets()
        async with httpx.AsyncClient(timeout=STATUS_TIMEOUT_S) as client:
            try:
                while True:
                    try:
                        await self._tick(client)
                    except Exception:
                        logger.exception("dj stream: poll failed, trying again next round")
                    await asyncio.sleep(POLL_INTERVAL_S)
            finally:
                for stream in list(self.streams.values()):
                    await stream.stop_recording()

    async def _tick(self, client: httpx.AsyncClient) -> None:
        """
        One poll: drop the streams that went off air, then start, finish or keep up each
        live one's recording.

        Args:
            client: Shared http client for icecast.
        """
        mounts = known_mounts()
        sources = await self._fetch_sources(client, mounts)
        live_rooms = {room_name(mount) for mount in sources}

        for room in [room for room in self.streams if room not in live_rooms]:
            await self.streams.pop(room).stop_recording()

        for mount, source in sources.items():
            await self._keep_up(mount, source, mounts.get(mount))

    async def _keep_up(self, mount: str, source: dict, guest_id: int | None) -> None:
        """
        Brings one live mount's stream up to date with icecast: makes it the first poll
        it's seen, finishes a recording whose ffmpeg has stopped (butt reconnected between
        polls, so that's two sets), and makes sure it's recording.

        Args:
            mount: Its mount path.
            source: Its entry in icecast's status.
            guest_id: Its dj's id, or None.
        """
        room = room_name(mount)
        started_at = parse_stream_start(source)
        stream = self.streams.get(room)
        if stream is None:
            stream = LiveStream(mount, guest_id, started_at)
            self.streams[room] = stream
        stream.guest_id, stream.started_at = guest_id, started_at

        # ffmpeg exits on its own when icecast ends the stream
        if stream.recorder_exited:
            await stream.finish_recording()
        if stream.recording:
            await stream.restart_meter_if_down()
        else:
            await stream.start_recording()

    async def _fetch_sources(self, client: httpx.AsyncClient, mounts: dict[str, int | None]) -> dict[str, dict]:
        """
        Asks icecast which of our mounts are on air.

        Logs once when icecast becomes unreachable and once when it's back, not every poll.

        Args:
            client: Shared http client for icecast.
            mounts: The mounts that count (known_mounts).

        Returns:
            dict[str, dict]: Each live mount's source entry, by mount path. Empty when
                they're all off air or icecast can't be reached.
        """
        url = f"{settings.ICECAST_URL}{ICECAST_STATUS_PATH}"
        try:
            response = await client.get(url)
            response.raise_for_status()
            icecast_status = response.json()
        except (httpx.HTTPError, ValueError) as err:
            if not self._icecast_unreachable:
                logger.warning(
                    f"dj stream: can't read icecast status at {url} ({err}). treating every stream "
                    "as off air. is the dj-stream container up? (pi/services/dj-stream)"
                )
                self._icecast_unreachable = True
            return {}

        if self._icecast_unreachable:
            logger.info("dj stream: icecast is reachable again")
            self._icecast_unreachable = False
        return find_live_sources(icecast_status, mounts)


# the one watcher for this process; main.py runs it, the routers read it
watcher = DjStreamWatcher()

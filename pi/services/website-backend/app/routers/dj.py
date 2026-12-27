"""
DJ router -- the live dj stream and its recorded sets, for the Opium Den's live section.

The streams themselves come from icecast on the pi's LAN (pi/services/dj-stream). Several
djs can be on air at once, each in their own live room, named for their mount. /dj/live
relays a room's stream so listeners reach it through the existing tunnel without icecast
ever being public, or from earlier on in the set (?at_s=, read from its recording as it
grows, app/dj_rewind.py). Only people in that room can listen: the stream's url carries the
room and the listener's id, name and look, which check them in as it starts and keep them
in while it plays (routers/dj_room.py). Recording and live state live in app/dj_stream.py, waveforms in
app/dj_waveform.py, and the live set's loudness (/dj/live/trace) in app/dj_live_meter.py.
Each set also has its chat: its live room's messages from while it was
recording, placed on its timeline so the set page can replay them, and the people who were
in its room (the room's saved visits, or for sets from before visits were saved, whoever
chatted), and can have a cover
image, uploaded while it's still recording or any time after. A dj's sets (and the
live status while they're on) say who played them. Reads are public; renaming, deleting,
setting cover images and making a set private are for the admin, or a dj on their
own sets. They can also add other djs who played it with them (a b2b off one pair of
decks), live or after: the set then names them too and is on their pages, but stays its
own dj's to change. A dj who's been added can take themselves off. A finished set can be
trimmed (its start and/or end cut off for good, app/dj_trim.py) by the same people who can
rename it.

A dj can make one of their finished sets private: then it's left out of every
public list and its reads 404 for anyone but them, the djs added to it and the admin. They
get it with their login, plus its access_key, which opens its audio and cover as ?key= (an <audio>
or <img> can't send a login).
"""

import asyncio
import hmac
import logging
import time
from collections.abc import AsyncGenerator, AsyncIterator
from dataclasses import asdict
from datetime import datetime, timedelta
from pathlib import Path

import anyio
import httpx
from app.database import get_db
from app.dependencies import DjActor, optional_dj_actor, require_dj_or_admin
from app.dj_rewind import follow_recording, recording_bytes_per_s, recording_offset_bytes
from app.dj_stream import (
    MIN_SET_DURATION_S,
    STATUS_TIMEOUT_S,
    LiveStream,
    delete_set_image_files,
    set_images_dir,
    watcher,
)
from app.dj_trim import TrimError, cut_recording
from app.dj_waveform import WaveformError, get_waveform, refresh_waveform, waveform_path
from app.file_streaming import ranged_file_response
from app.image_utils import store_photo
from app.kiln_firings import utc_now_naive
from app.models import (
    DjChatMessage,
    DjGuest,
    DjRoomVisit,
    DjRoomVisitPhoto,
    DjSet,
    DjSetCoDj,
    DjSetGuest,
    DjSetImage,
)
from app.models.dj import author_id, dj_set_access_key
from app.routers.dj_chat import off_air_detail
from app.routers.dj_room import NOT_IN_ROOM_DETAIL, keep_listener_in_room
from app.schemas import (
    DJ_ROOM_CHARACTER_COUNT,
    MAX_DJ_CHAT_NICKNAME_LENGTH,
    MAX_DJ_ROOM_NAME_LENGTH,
    DjGuestPublic,
    DjLiveStream,
    DjLiveTrace,
    DjSetChatMessage,
    DjSetImageRead,
    DjSetRead,
    DjSetTrim,
    DjSetUpdate,
    DjSetVisit,
    DjSetWaveform,
    DjStreamStatus,
    _one_line,
)
from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import or_
from sqlalchemy.orm import Query as SqlQuery
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dj", tags=["DJ"])

# each listener is one ~320 kbps stream through the pi's upload and the tunnel, whichever
# room they're in, so this counts every room together. well past any realistic crowd,
# but it stops a script from opening hundreds
MAX_LIVE_LISTENERS = 25
SET_MEDIA_TYPE = "audio/mpeg"
# the free text fields a PATCH /sets/{id} can change, which a blank clears
DJ_SET_TEXT_FIELDS = {"title", "description"}
# listeners hear the stream roughly 5-15 s behind the decks (see dj-stream.md), so a
# message reacts to whatever was in the recording about this long before it was sent
LISTENER_LAG_S = 8
# a browser in the room checks in every 15 s, so its last check-in can be this far
# before it actually left. a visit's end is pushed out by this, so someone who stayed to
# the end is still there at the end of the replay
ROOM_CHECK_IN_INTERVAL_S = 15
# a listener's stream keeps them in the room as often as their page would check in
LISTENER_TOUCH_INTERVAL_S = ROOM_CHECK_IN_INTERVAL_S
# a listener id is a sha256 hex digest (app/dj_room.py hash_key)
MAX_LISTENER_ID_LENGTH = 64
# a phone photo is a few MB. room for big ones without letting one fill the ssd
MAX_SET_IMAGE_BYTES = 40 * 1024 * 1024
BYTES_PER_MB = 1024 * 1024
# the site asks for an image by its id (?v=), and a new upload gets a new id, so a given
# url never changes and browsers and cloudflare can hang on to it
SET_IMAGE_CACHE_CONTROL = "public, max-age=31536000, immutable"
# a private set's cover is for one browser only, never a shared cache like cloudflare's
PRIVATE_SET_IMAGE_CACHE_CONTROL = "private, no-store"
# one trim at a time: two on the same set at once would cut the file twice off the old times
_trim_lock = asyncio.Lock()


def set_audio_path(dj_set: DjSet) -> Path:
    """
    A set's mp3, checked to be on disk.

    Args:
        dj_set: The set.

    Returns:
        Path: The mp3.

    Raises:
        HTTPException: 404 if the file's gone.
    """
    path = Path(dj_set.file_path)
    if not path.exists():
        logger.error(f"dj sets: set {dj_set.id}'s file {path} is missing from disk")
        raise HTTPException(status_code=404, detail=f"dj set {dj_set.id}'s recording is missing on the pi")
    return path


def offset_in_set(moment: datetime, dj_set: DjSet) -> float:
    """
    Where in a set's recording something that happened in the room belongs: listeners
    hear the stream LISTENER_LAG_S behind, so it lines up with what they were hearing.

    Args:
        moment: When it happened, naive UTC.
        dj_set: The finished set.

    Returns:
        float: Seconds into the recording, kept between its start and end.
    """
    after_start_s = (moment - dj_set.started_at).total_seconds()
    return min(max(after_start_s - LISTENER_LAG_S, 0), dj_set.duration_s)


def in_set_room(query: SqlQuery, room_column, dj_set: DjSet) -> SqlQuery:
    """
    Narrows a query of chat messages or visits to a set's own live room. Rows from when
    there was one room (no room) count for any set, and a set from then takes every room.

    Args:
        query: The query.
        room_column: The rows' room column, like DjChatMessage.room.
        dj_set: The set.

    Returns:
        The narrowed query.
    """
    if dj_set.room is None:
        return query
    return query.filter(or_(room_column == dj_set.room, room_column.is_(None)))


def set_chat_messages(db: Session, dj_set: DjSet) -> list[DjChatMessage]:
    """
    A set's live room's chat from while it was on.

    Args:
        db: Database session.
        dj_set: The finished set.

    Returns:
        list[DjChatMessage]: Oldest first.
    """
    # the last few seconds of the set reach listeners after it ends, and they can still
    # react to it while the room's poll catches up on the stream being over
    window_end = dj_set.ended_at + timedelta(seconds=LISTENER_LAG_S)
    query = db.query(DjChatMessage).filter(
        DjChatMessage.created_at >= dj_set.started_at, DjChatMessage.created_at <= window_end
    )
    return in_set_room(query, DjChatMessage.room, dj_set).order_by(DjChatMessage.id).all()


def visits_from_chat(messages: list[DjChatMessage], dj_set: DjSet) -> list[DjSetVisit]:
    """
    Stands in for the room's visits on sets from before they were saved: everyone who
    chatted, there from their first message to the end of the set (when they really
    came and went wasn't kept). Characters go in the order they first spoke, and names
    match ignoring case like the room's.

    Args:
        messages: The set's chat, oldest first.
        dj_set: The finished set.

    Returns:
        list[DjSetVisit]: One stay per chatter.
    """
    first_by_name: dict[str, DjChatMessage] = {}
    for message in messages:
        first_by_name.setdefault(message.nickname.lower(), message)
    return [
        DjSetVisit(nickname=message.nickname, avatar=avatar, author_id=message.author_id, from_s=offset_in_set(message.created_at, dj_set), to_s=dj_set.duration_s)
        for avatar, message in enumerate(first_by_name.values())
    ]


def place_on_timeline(message: DjChatMessage, dj_set: DjSet) -> DjSetChatMessage:
    """
    Works out where in a set's recording a chat message belongs.

    Args:
        message: A message sent while the set was live.
        dj_set: The finished set.

    Returns:
        DjSetChatMessage: The message with offset_s, kept between the set's start and end.
    """
    return DjSetChatMessage(
        id=message.id,
        nickname=message.nickname,
        content=message.content,
        created_at=message.created_at,
        author_id=message.author_id,
        offset_s=offset_in_set(message.created_at, dj_set),
    )


def get_finished_set(db: Session, set_id: int) -> DjSet:
    """
    Looks up a set that's done recording.

    Args:
        db: Database session.
        set_id: The set's id.

    Returns:
        DjSet: The set.

    Raises:
        HTTPException: 404 if there's no such set, or it's still recording.
    """
    dj_set = db.get(DjSet, set_id)
    if dj_set is None or dj_set.ended_at is None:
        raise HTTPException(status_code=404, detail=f"no finished dj set with id {set_id}")
    return dj_set


def check_can_edit(actor: DjActor, dj_set: DjSet) -> None:
    """
    Makes sure whoever's asking can change a set: the admin can change any, a dj
    only their own.

    Args:
        actor: Who's asking.
        dj_set: The set.

    Raises:
        HTTPException: 403 if it's a guest and the set isn't theirs.
    """
    if actor.is_admin:
        return
    owner = dj_set.dj
    if owner is None or owner.id != actor.guest.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"dj set {dj_set.id} isn't one of yours, so you can't change it",
        )


def get_any_set(db: Session, set_id: int) -> DjSet:
    """
    Looks up a set, finished or still recording.

    Args:
        db: Database session.
        set_id: The set's id.

    Returns:
        DjSet: The set.

    Raises:
        HTTPException: 404 if there's no such set.
    """
    dj_set = db.get(DjSet, set_id)
    if dj_set is None:
        raise HTTPException(status_code=404, detail=f"no dj set with id {set_id}")
    return dj_set


def can_see(dj_set: DjSet, actor: DjActor | None, key: str | None) -> bool:
    """
    Whether someone can see a set. Public ones and one still recording (it's live for
    everyone) anybody can; a private one only its djs, the admin, or whoever has its
    access key.

    Args:
        dj_set: The set.
        actor: The admin or a dj, None for the public.
        key: The ?key= sent, if any.

    Returns:
        bool: True if they can see it.
    """
    if not dj_set.is_private or dj_set.ended_at is None:
        return True
    if actor is not None and (actor.is_admin or dj_set.is_played_by(actor.guest)):
        return True
    # bytes, since compare_digest won't take a str with non-ascii characters in it
    return key is not None and hmac.compare_digest(key.encode(), dj_set_access_key(dj_set.id).encode())


def check_can_see(dj_set: DjSet, actor: DjActor | None, key: str | None) -> None:
    """
    Makes sure someone can see a set (can_see). A private set looks like no set at all
    to anyone else, so it doesn't give away that it's there.

    Args:
        dj_set: The set.
        actor: The admin or a dj, None for the public.
        key: The ?key= sent, if any.

    Raises:
        HTTPException: 404 if they can't.
    """
    if not can_see(dj_set, actor, key):
        raise HTTPException(status_code=404, detail=f"no dj set with id {dj_set.id}")


def get_visible_set(db: Session, set_id: int, actor: DjActor | None, key: str | None) -> DjSet:
    """
    Looks up a finished set that whoever's asking can see.

    Args:
        db: Database session.
        set_id: The set's id.
        actor: The admin or a dj, None for the public.
        key: The ?key= sent, if any.

    Returns:
        DjSet: The set.

    Raises:
        HTTPException: 404 if there's no such finished set, or it's private to someone else.
    """
    dj_set = get_finished_set(db, set_id)
    check_can_see(dj_set, actor, key)
    return dj_set


def live_stream_status(db: Session, stream: LiveStream) -> DjLiveStream:
    """
    A live stream's status with what the watcher doesn't keep filled in: its recording
    set's cover image, the dj on air and the djs playing with them.

    Args:
        db: Database session.
        stream: The live stream.

    Returns:
        DjLiveStream: Its status.
    """
    stream_status = stream.status()
    recording = db.get(DjSet, stream_status.set_id) if stream_status.set_id is not None else None
    stream_status.image_id = recording.image_id if recording is not None else None
    guest = db.get(DjGuest, stream.guest_id) if stream.guest_id is not None else None
    stream_status.dj = DjGuestPublic.model_validate(guest) if guest is not None else None
    co_djs = recording.co_djs if recording is not None else []
    stream_status.co_djs = [DjGuestPublic.model_validate(co_dj) for co_dj in co_djs]
    return stream_status


@router.get("/status", response_model=DjStreamStatus)
def get_stream_status(db: Session = Depends(get_db)) -> DjStreamStatus:
    """
    Who's on air right now, each in their own live room. Updated every few seconds, so
    it's cheap to poll.

    Args:
        db: Database session, for each recording set's cover image and dj.

    Returns:
        DjStreamStatus: whether anyone's live, how many are listening through /dj/live in
            all, and each live stream: its room, since when, its listeners, the set being
            recorded with its cover image's id, the dj on (null if it has none), and the
            djs playing with them.
    """
    return DjStreamStatus(
        live=watcher.live,
        listeners=watcher.listeners,
        streams=[live_stream_status(db, stream) for stream in watcher.streams.values()],
    )


@router.get("/live/trace", response_model=DjLiveTrace)
async def get_live_trace(room: str = Query(..., max_length=MAX_DJ_ROOM_NAME_LENGTH)) -> DjLiveTrace:
    """
    A live room's set's loudness so far, a bar per stretch of it, for the live monitor's
    trace. Measured as it streams (app/dj_live_meter.py), so it's cheap to poll. Off air,
    or in the first second or two of a set, there are no bars yet.

    Args:
        room: The room's name.

    Returns:
        DjLiveTrace: whether it's live, how long each bar covers, and the bars.
    """
    stream = watcher.stream(room)
    if stream is None:
        return DjLiveTrace(live=False, interval_s=0, peaks=[])
    interval_s, peaks = stream.meter.trace()
    return DjLiveTrace(live=True, interval_s=interval_s, peaks=peaks)


@router.get("/live")
async def listen_live(
    room: str = Query(..., max_length=MAX_DJ_ROOM_NAME_LENGTH),
    listener: str = Query("", max_length=MAX_LISTENER_ID_LENGTH),
    name: str = Query("", max_length=MAX_DJ_CHAT_NICKNAME_LENGTH),
    avatar: int | None = Query(None, ge=0, lt=DJ_ROOM_CHARACTER_COUNT),
    photo: int | None = Query(None, ge=1),
    at_s: float | None = Query(None, ge=0),
) -> StreamingResponse:
    """
    A live room's stream, for an <audio> element: relayed from icecast, or with at_s from
    that far into the set, read from its recording and kept up with as it grows (so it
    stays that far behind live). Only for someone in that room, and the url's what brings
    them in: their listener id with the name and look they picked checks them in as it
    starts (or brings them back if they'd stepped out), and while it plays it keeps them in
    (every LISTENER_TOUCH_INTERVAL_S), so they stay on the stage with their phone locked or
    the room closed. Either way they count as one of the room's listeners.

    Args:
        room: The live room's name.
        listener: The browser's listener id, the sha256 of its chat owner key.
        name: Their chat name.
        avatar: The character they picked, or None for a picture.
        photo: The picture they picked, or None for a character.
        at_s: Seconds since the stream's started_at (the same clock as /dj/status and the
            live trace) to play from, or None for live.

    Returns:
        StreamingResponse: An endless audio/mpeg stream until the set ends (and, from the
            recording, it's been read to the end) or the listener leaves.

    Raises:
        HTTPException: 403 without a listener id, a name and a look, or when someone else
            has the name this set; 503 when the room's off air, the listener cap is hit,
            icecast won't serve it, or (at_s) the recording hasn't started yet.
    """
    stream = watcher.stream(room)
    if stream is None:
        raise HTTPException(status_code=503, detail=f"{off_air_detail(room)} -- check /dj/status")
    if not listener:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=NOT_IN_ROOM_DETAIL)
    nickname = _one_line(name)
    refused = await run_in_threadpool(keep_listener_in_room, stream, listener, nickname, avatar, photo)
    if refused is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=refused)
    if watcher.listeners >= MAX_LIVE_LISTENERS:
        raise HTTPException(
            status_code=503,
            detail=f"the stream's full ({MAX_LIVE_LISTENERS} listeners) -- try again in a bit",
        )

    chunks = recording_chunks(stream, at_s) if at_s is not None else await icecast_chunks(stream)
    return StreamingResponse(
        serve_listener(stream, chunks, listener, nickname, avatar, photo),
        media_type=SET_MEDIA_TYPE,
        headers={"Cache-Control": "no-store"},
    )


async def icecast_chunks(stream: LiveStream) -> AsyncGenerator[bytes, None]:
    """
    Opens a room's mount on icecast, for relaying it live.

    Args:
        stream: The room's live stream.

    Returns:
        AsyncGenerator[bytes, None]: Icecast's bytes as they come. Closing it hangs up on icecast.

    Raises:
        HTTPException: 503 if icecast can't be reached or won't serve the mount.
    """
    # no read timeout: a live stream can go quiet between tracks without being over
    client = httpx.AsyncClient(timeout=httpx.Timeout(STATUS_TIMEOUT_S, read=None))
    upstream_url = stream.stream_url()
    try:
        upstream = await client.send(client.build_request("GET", upstream_url), stream=True)
    except httpx.HTTPError as err:
        await client.aclose()
        logger.warning(f"dj live: couldn't open the icecast stream at {upstream_url} ({err})")
        raise HTTPException(status_code=503, detail="couldn't reach the stream on the pi -- try again in a bit") from err

    if upstream.status_code != status.HTTP_200_OK:
        await upstream.aclose()
        await client.aclose()
        logger.warning(f"dj live: icecast answered {upstream.status_code} for {upstream_url}")
        raise HTTPException(status_code=503, detail="the stream just ended or hasn't started yet -- try again in a bit")
    return relay_upstream(upstream, client)


async def relay_upstream(upstream: httpx.Response, client: httpx.AsyncClient) -> AsyncGenerator[bytes, None]:
    """
    Passes along icecast's open response, closing it however the listener leaves.

    Args:
        upstream: Icecast's open response for the mount.
        client: The client that opened it, closed here with it.

    Yields:
        bytes: The stream, as icecast sends it.
    """
    try:
        async for chunk in upstream.aiter_raw():
            yield chunk
    finally:
        # the listener leaving cancels this, and the cleanup awaits need to run anyway
        with anyio.CancelScope(shield=True):
            await upstream.aclose()
            await client.aclose()


def recording_chunks(stream: LiveStream, at_s: float) -> AsyncGenerator[bytes, None]:
    """
    A room's set from at_s on, out of its recording (app/dj_rewind.py).

    Args:
        stream: The room's live stream.
        at_s: Seconds since the stream's started_at.

    Returns:
        AsyncGenerator[bytes, None]: The recording from there, followed until the set ends.

    Raises:
        HTTPException: 503 if it isn't recording yet (the first few seconds of a set) or
            the file's not there.
    """
    recording = stream.current_recording
    if recording is None or not recording.path.exists():
        raise HTTPException(
            status_code=503,
            detail="the set's only just starting, so there's nothing to go back to yet -- listen live instead",
        )
    # the stream's clock starts when butt connected, the file's when ffmpeg did (a poll later)
    stream_started_at = stream.started_at or recording.started_at
    file_at_s = at_s - (recording.started_at - stream_started_at).total_seconds()
    recorded_s = (utc_now_naive() - recording.started_at).total_seconds()
    size_bytes = recording.path.stat().st_size

    def still_recording() -> bool:
        """whether the recorder's still adding to this set's file."""
        current = stream.current_recording
        return watcher.stream(stream.room) is stream and current is not None and current.set_id == recording.set_id

    return follow_recording(
        recording.path,
        recording_offset_bytes(file_at_s, size_bytes, recorded_s),
        recording_bytes_per_s(size_bytes, recorded_s),
        still_recording,
    )


async def serve_listener(
    stream: LiveStream,
    chunks: AsyncGenerator[bytes, None],
    listener: str,
    nickname: str,
    avatar: int | None,
    photo: int | None,
) -> AsyncIterator[bytes]:
    """
    Sends a room's audio to one listener, keeping them in the room and the stream's
    listener count right, however it ends.

    Args:
        stream: The room's live stream.
        chunks: The audio, live (icecast_chunks) or from the recording (recording_chunks).
            Closed here when the listener leaves.
        listener: Their listener id.
        nickname: Their chat name, on one line.
        avatar: Their character, or None.
        photo: Their picture, or None.

    Yields:
        bytes: The audio.
    """
    stream.listeners += 1
    touched_at = time.monotonic()
    try:
        async for chunk in chunks:
            yield chunk
            if time.monotonic() - touched_at >= LISTENER_TOUCH_INTERVAL_S:
                touched_at = time.monotonic()
                await run_in_threadpool(keep_listener_in_room, stream, listener, nickname, avatar, photo)
    finally:
        stream.listeners -= 1
        with anyio.CancelScope(shield=True):
            await chunks.aclose()


@router.get("/sets", response_model=list[DjSetRead])
def list_sets(actor: DjActor | None = Depends(optional_dj_actor), db: Session = Depends(get_db)) -> list[DjSet]:
    """
    Every finished set, newest first. One still recording isn't listed until it's done.
    Private sets are left out, except for the admin (all of them) and a dj (the ones
    they played, their own or added to).

    Args:
        actor: The admin or a dj, from an optional login; None for the public.
        db: Database session.

    Returns:
        List[DjSet]: The sets.
    """
    query = db.query(DjSet).filter(DjSet.ended_at.is_not(None))
    if actor is None:
        query = query.filter(DjSet.is_private.is_(False))
    elif not actor.is_admin:
        query = query.outerjoin(DjSetGuest, DjSetGuest.set_id == DjSet.id).filter(
            or_(
                DjSet.is_private.is_(False),
                DjSetGuest.guest_id == actor.guest.id,
                DjSet.co_dj_links.any(DjSetCoDj.guest_id == actor.guest.id),
            )
        )
    return query.order_by(DjSet.started_at.desc()).all()


@router.get("/sets/{set_id}/audio")
def get_set_audio(
    set_id: int,
    request: Request,
    key: str | None = None,
    actor: DjActor | None = Depends(optional_dj_actor),
    db: Session = Depends(get_db),
) -> Response:
    """
    A set's mp3, with range support so the player can seek.

    Args:
        set_id: The set's id.
        request: Incoming request (for its Range header).
        key: A private set's access key, for an <audio> that can't send a login.
        actor: The admin or a dj, from an optional login.
        db: Database session.

    Returns:
        Response: The whole file, or the range asked for.

    Raises:
        HTTPException: 404 if the set or its file is missing (or it's private to someone
            else), 416 for a bad range.
    """
    path = set_audio_path(get_visible_set(db, set_id, actor, key))
    return ranged_file_response(path, SET_MEDIA_TYPE, request.headers.get("range"))


@router.get("/sets/{set_id}", response_model=DjSetRead)
def get_set(
    set_id: int,
    key: str | None = None,
    actor: DjActor | None = Depends(optional_dj_actor),
    db: Session = Depends(get_db),
) -> DjSet:
    """
    One finished set, for its own page.

    Args:
        set_id: The set's id.
        key: A private set's access key.
        actor: The admin or a dj, from an optional login.
        db: Database session.

    Returns:
        DjSet: The set.

    Raises:
        HTTPException: 404 if there's no such set, it's still recording, or it's private
            to someone else.
    """
    return get_visible_set(db, set_id, actor, key)


@router.get("/sets/{set_id}/chat", response_model=list[DjSetChatMessage])
def get_set_chat(
    set_id: int,
    key: str | None = None,
    actor: DjActor | None = Depends(optional_dj_actor),
    db: Session = Depends(get_db),
) -> list[DjSetChatMessage]:
    """
    A set's live room's chat from while it was on, each message placed on the set's
    timeline, so it can replay as the recording plays. Messages deleted by the admin are
    gone from here too.

    Args:
        set_id: The set's id.
        key: A private set's access key.
        actor: The admin or a dj, from an optional login.
        db: Database session.

    Returns:
        list[DjSetChatMessage]: Oldest first, with offset_s into the recording.

    Raises:
        HTTPException: 404 if there's no such finished set (or it's private to someone else).
    """
    dj_set = get_visible_set(db, set_id, actor, key)
    return [place_on_timeline(message, dj_set) for message in set_chat_messages(db, dj_set)]


@router.get("/sets/{set_id}/people", response_model=list[DjSetVisit])
def get_set_people(
    set_id: int,
    key: str | None = None,
    actor: DjActor | None = Depends(optional_dj_actor),
    db: Session = Depends(get_db),
) -> list[DjSetVisit]:
    """
    Who was in a set's live room during it, each stay placed on the set's timeline, so the
    set's page can show them as it replays, as the character or photo they were. From the
    room's saved visits; for sets from before those were saved, whoever chatted stands in
    (visits_from_chat).

    Args:
        set_id: The set's id.
        key: A private set's access key.
        actor: The admin or a dj, from an optional login.
        db: Database session.

    Returns:
        list[DjSetVisit]: In the order they came in. Someone who left and came back has a stay for each.

    Raises:
        HTTPException: 404 if there's no such finished set (or it's private to someone else).
    """
    dj_set = get_visible_set(db, set_id, actor, key)
    query = db.query(DjRoomVisit).filter(
        DjRoomVisit.joined_at <= dj_set.ended_at, DjRoomVisit.last_seen_at >= dj_set.started_at
    )
    visits = in_set_room(query, DjRoomVisit.room, dj_set).order_by(DjRoomVisit.joined_at, DjRoomVisit.id).all()
    if not visits:
        return visits_from_chat(set_chat_messages(db, dj_set), dj_set)
    visit_photos = (
        db.query(DjRoomVisitPhoto).filter(DjRoomVisitPhoto.visit_id.in_([visit.id for visit in visits])).all()
    )
    photo_by_visit = {row.visit_id: row.photo_id for row in visit_photos}
    return [
        DjSetVisit(
            nickname=visit.nickname,
            avatar=visit.avatar,
            photo_id=photo_by_visit.get(visit.id),
            author_id=author_id(visit.author_key_hash) if visit.author_key_hash else None,
            from_s=offset_in_set(visit.joined_at, dj_set),
            to_s=offset_in_set(visit.last_seen_at + timedelta(seconds=ROOM_CHECK_IN_INTERVAL_S), dj_set),
        )
        for visit in visits
    ]


def _waveform_source(db: Session, set_id: int, actor: DjActor | None, key: str | None) -> tuple[Path, float | None]:
    """
    Looks up what's needed to work out a set's waveform, so the db read stays off the
    event loop.

    Args:
        db: Database session.
        set_id: The set's id.
        actor: The admin or a dj, None for the public.
        key: A private set's access key, if sent.

    Returns:
        The set's mp3 path and its duration in seconds.

    Raises:
        HTTPException: 404 if the set or its file is missing (or it's private to someone else).
    """
    dj_set = get_visible_set(db, set_id, actor, key)
    return set_audio_path(dj_set), dj_set.duration_s


@router.get("/sets/{set_id}/waveform", response_model=DjSetWaveform)
async def get_set_waveform(
    set_id: int,
    key: str | None = None,
    actor: DjActor | None = Depends(optional_dj_actor),
    db: Session = Depends(get_db),
) -> DjSetWaveform:
    """
    A set's waveform: its loudness in about a thousand even slices. Worked out when the
    set finishes, or on the first request (a few seconds) for one that predates that.

    Args:
        set_id: The set's id.
        key: A private set's access key.
        actor: The admin or a dj, from an optional login.
        db: Database session.

    Returns:
        DjSetWaveform: The peaks, each 0 to 1.

    Raises:
        HTTPException: 404 if the set or its file is missing (or it's private to someone
            else), 500 if ffmpeg can't read the mp3.
    """
    path, duration_s = await run_in_threadpool(_waveform_source, db, set_id, actor, key)
    try:
        peaks = await get_waveform(path, duration_s)
    except WaveformError as err:
        logger.error(f"dj sets: no waveform for set {set_id} ({err})")
        raise HTTPException(
            status_code=500,
            detail=f"couldn't work out set {set_id}'s waveform, ffmpeg can't read its mp3 -- check the backend logs",
        ) from err
    return DjSetWaveform(peaks=peaks)


def set_private(dj_set: DjSet, is_private: bool) -> None:
    """
    Makes a set private or public again. Only a set with a dj can be private, since
    there'd be nobody but the admin to see one without (sets from before Tyler had a dj
    profile, until scripts/create_dj_guest.py --admin claims them).

    Args:
        dj_set: The set.
        is_private: Whether it should be private.

    Raises:
        HTTPException: 409 if it's a set with no dj being made private.
    """
    if is_private and dj_set.dj is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"dj set {dj_set.id} has no dj, so there's nobody to keep it private for -- delete it instead",
        )
    dj_set.is_private = is_private
    logger.info(f"dj sets: set {dj_set.id} is now {'private' if is_private else 'public'}")


@router.patch("/sets/{set_id}", response_model=DjSetRead)
def update_set(
    set_id: int,
    update: DjSetUpdate,
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> DjSet:
    """
    Edits a set's title, description and whether it's private (the admin, or a dj
    on their own set). Only the fields sent change.

    Args:
        set_id: The set's id.
        update: The new title, description and/or is_private; a blank or null title or
            description clears it, a null is_private is ignored.
        actor: Who's asking.
        db: Database session.

    Returns:
        DjSet: The updated set.

    Raises:
        HTTPException: 401 without a valid token, 403 if it's not their set, 404 if
            there's no such finished set, 409 if it's a set with no dj being made private.
    """
    dj_set = get_finished_set(db, set_id)
    check_can_edit(actor, dj_set)
    sent = update.model_fields_set
    for field in sent & DJ_SET_TEXT_FIELDS:
        value = (getattr(update, field) or "").strip()
        setattr(dj_set, field, value or None)
    if "is_private" in sent and update.is_private is not None:
        set_private(dj_set, update.is_private)
    db.commit()
    db.refresh(dj_set)
    return dj_set


def _trim_source(db: Session, set_id: int, actor: DjActor, trim: DjSetTrim) -> Path:
    """
    Checks a trim can go ahead, before any file's touched.

    Args:
        db: Database session.
        set_id: The set's id.
        actor: Who's asking.
        trim: The part to keep.

    Returns:
        Path: The set's mp3.

    Raises:
        HTTPException: 403 if it's not their set, 404 if there's no such finished set or
            its file's gone, 400 if the part to keep isn't inside the set, cuts nothing, or
            is shorter than a set's allowed to be.
    """
    dj_set = get_finished_set(db, set_id)
    check_can_edit(actor, dj_set)
    if trim.end_s <= trim.start_s or trim.end_s > dj_set.duration_s:
        raise HTTPException(
            status_code=400,
            detail=f"the part to keep has to start before it ends and end by {dj_set.duration_s} s -- reload the set and pick again",
        )
    if trim.start_s == 0 and trim.end_s == dj_set.duration_s:
        raise HTTPException(status_code=400, detail="that keeps the whole set, so there's nothing to trim -- move the start or the end in")
    if trim.end_s - trim.start_s < MIN_SET_DURATION_S:
        raise HTTPException(
            status_code=400,
            detail=f"a set has to be at least {MIN_SET_DURATION_S} s long -- keep more of it, or delete it instead",
        )
    return set_audio_path(dj_set)


def _save_trim(db: Session, set_id: int, trim: DjSetTrim, size_bytes: int) -> DjSetRead:
    """
    Moves a trimmed set's times in to match its cut mp3, so its chat and people still line
    up with the audio.

    Args:
        db: Database session. Committed here.
        set_id: The set's id.
        trim: The part that was kept.
        size_bytes: The cut mp3's size.

    Returns:
        DjSetRead: The set as it is now.
    """
    dj_set = get_finished_set(db, set_id)
    recording_started_at = dj_set.started_at
    dj_set.started_at = recording_started_at + timedelta(seconds=trim.start_s)
    dj_set.ended_at = recording_started_at + timedelta(seconds=trim.end_s)
    dj_set.duration_s = round(trim.end_s - trim.start_s)
    dj_set.size_bytes = size_bytes
    db.commit()
    db.refresh(dj_set)
    return DjSetRead.model_validate(dj_set)


@router.post("/sets/{set_id}/trim", response_model=DjSetRead)
async def trim_set(
    set_id: int,
    trim: DjSetTrim,
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> DjSetRead:
    """
    Cuts a finished set down to start_s..end_s, for good (the admin, or a dj on their own
    set): the mp3 is cut, its start and end times move in so its chat and the people in its
    room still line up, and its waveform's worked out again. Takes a few seconds.

    Args:
        set_id: The set's id.
        trim: The part to keep, in seconds into the set as it is now.
        actor: Who's asking.
        db: Database session.

    Returns:
        DjSetRead: The trimmed set.

    Raises:
        HTTPException: 401 without a valid token, 403 if it's not their set, 404 if there's
            no such finished set or its file's gone, 400 for a part to keep that doesn't
            work (_trim_source), 500 if ffmpeg can't cut it (the set's left as it was).

    Side effects:
        Replaces the mp3 and its cached waveform.
    """
    async with _trim_lock:
        path = await run_in_threadpool(_trim_source, db, set_id, actor, trim)
        try:
            size_bytes = await cut_recording(path, trim.start_s, trim.end_s)
        except TrimError as err:
            logger.error(f"dj sets: couldn't trim set {set_id} ({err})")
            raise HTTPException(
                status_code=500,
                detail=f"couldn't trim set {set_id}, ffmpeg failed and it's left as it was -- check the backend logs",
            ) from err
        trimmed = await run_in_threadpool(_save_trim, db, set_id, trim, size_bytes)
        await refresh_waveform(path, trimmed.duration_s)
    logger.info(f"dj sets: trimmed set {set_id} to {trim.start_s:.1f}-{trim.end_s:.1f} s, {trimmed.duration_s} s now")
    return trimmed


@router.delete("/sets/{set_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_set(
    set_id: int,
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> None:
    """
    Deletes a set and its recording (the admin, or a dj on their own set).

    Args:
        set_id: The set's id.
        actor: Who's asking.
        db: Database session.

    Raises:
        HTTPException: 401 without a valid token, 403 if it's not their set, 404 if
            there's no such finished set.

    Side effects:
        Removes the mp3, its cached waveform and its cover image from disk. Its chat stays,
        like the rest of the room's history.
    """
    dj_set = get_finished_set(db, set_id)
    check_can_edit(actor, dj_set)
    remove_set(db, dj_set)
    db.commit()


def remove_set(db: Session, dj_set: DjSet) -> None:
    """
    Deletes a set with its recording, waveform and cover. The caller commits.

    Args:
        db: Database session.
        dj_set: The set.
    """
    path = Path(dj_set.file_path)
    path.unlink(missing_ok=True)
    waveform_path(path).unlink(missing_ok=True)
    delete_set_image_files(dj_set.image)
    db.delete(dj_set)
    logger.info(f"dj sets: deleted set {dj_set.id} ({path.name})")


@router.put("/sets/{set_id}/djs/{guest_id}", response_model=list[DjGuestPublic])
def add_co_dj(
    set_id: int,
    guest_id: int,
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> list[DjGuest]:
    """
    Adds another dj to a set (the admin, or a dj on their own set), so it names them and is
    on their page too. Works while the set's still recording. Does nothing if they're on it
    already.

    Args:
        set_id: The set's id.
        guest_id: The dj to add.
        actor: Who's asking.
        db: Database session.

    Returns:
        list[DjGuest]: Every dj added to the set, in the order they were.

    Raises:
        HTTPException: 401 without a valid token, 403 if it's not their set, 404 if there's
            no such set or no such dj on the site, 409 if the set has no dj to add one to,
            or they're its own dj.
    """
    dj_set = get_any_set(db, set_id)
    check_can_edit(actor, dj_set)
    if dj_set.dj is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"dj set {set_id} has no dj of its own to add one to -- claim it with scripts/create_dj_guest.py --admin first",
        )
    co_dj = db.get(DjGuest, guest_id)
    if co_dj is None or co_dj.approved_at is None or not co_dj.is_active:
        raise HTTPException(status_code=404, detail=f"no dj {guest_id} to add -- reload the page and pick again")
    if co_dj.id == dj_set.dj.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"it's already {co_dj.name}'s set -- pick someone else")
    if not dj_set.is_played_by(co_dj):
        dj_set.co_dj_links.append(DjSetCoDj(guest_id=co_dj.id, added_at=utc_now_naive()))
        db.commit()
        db.refresh(dj_set)
        logger.info(f"dj sets: added {co_dj.username} to set {set_id}")
    return dj_set.co_djs


@router.delete("/sets/{set_id}/djs/{guest_id}", response_model=list[DjGuestPublic])
def remove_co_dj(
    set_id: int,
    guest_id: int,
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> list[DjGuest]:
    """
    Takes an added dj off a set: the admin, the set's own dj, or the added dj themselves.
    Does nothing if they're not on it.

    Args:
        set_id: The set's id.
        guest_id: The dj to take off.
        actor: Who's asking.
        db: Database session.

    Returns:
        list[DjGuest]: The djs still added to the set, in the order they were.

    Raises:
        HTTPException: 401 without a valid token, 403 if it's neither their set nor
            themselves, 404 if there's no such set.
    """
    dj_set = get_any_set(db, set_id)
    removing_self = actor.guest is not None and dj_set.is_played_by(actor.guest) and actor.guest.id == guest_id
    if not removing_self:
        check_can_edit(actor, dj_set)
    link = next((link for link in dj_set.co_dj_links if link.guest_id == guest_id), None)
    if link is not None:
        dj_set.co_dj_links.remove(link)
        db.commit()
        db.refresh(dj_set)
        logger.info(f"dj sets: took dj {guest_id} off set {set_id}")
    return dj_set.co_djs


@router.put("/sets/{set_id}/image", response_model=DjSetImageRead)
def upload_set_image(
    set_id: int,
    file: UploadFile = File(...),
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> DjSetImage:
    """
    Sets a set's cover image (the admin, or a dj on their own set), replacing any
    it had. Works while the set's still recording too. HEIC and sideways phone photos get
    converted like gallery uploads.

    Args:
        set_id: The set's id.
        file: The image.
        actor: Who's asking.
        db: Database session.

    Returns:
        DjSetImage: The new image. Its id is new, which is what busts the site's caches.

    Raises:
        HTTPException: 401 without a valid token, 403 if it's not their set, 404 if
            there's no such set, 413 if the file's too big, 400 if it isn't an image.

    Side effects:
        Saves the image and a thumbnail under DJ_SETS_DIR/images, and deletes the old ones.
    """
    dj_set = get_any_set(db, set_id)
    check_can_edit(actor, dj_set)
    content = file.file.read(MAX_SET_IMAGE_BYTES + 1)
    if len(content) > MAX_SET_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"{file.filename} is over {MAX_SET_IMAGE_BYTES // BYTES_PER_MB} MB -- shrink it or pick a smaller one",
        )
    stored = store_photo(set_images_dir(), f"set_{set_id}", content, file.filename or "cover")
    fields = asdict(stored)
    # the image row has no column for it
    fields.pop("file_size")

    if dj_set.image is not None:
        delete_set_image_files(dj_set.image)
        dj_set.image = None
        # the old row has to be gone before the new one goes in, set_id is unique
        db.flush()
    image = DjSetImage(**fields)
    dj_set.image = image
    db.commit()
    db.refresh(image)
    logger.info(f"dj sets: set {set_id} has a new cover image ({image.id})")
    return image


@router.delete("/sets/{set_id}/image", status_code=status.HTTP_204_NO_CONTENT)
def delete_set_image(
    set_id: int,
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> None:
    """
    Takes a set's cover image off (the admin, or a dj on their own set). Does
    nothing if it hasn't got one.

    Args:
        set_id: The set's id.
        actor: Who's asking.
        db: Database session.

    Raises:
        HTTPException: 401 without a valid token, 403 if it's not their set, 404 if
            there's no such set.

    Side effects:
        Deletes the image and its thumbnail from disk.
    """
    dj_set = get_any_set(db, set_id)
    check_can_edit(actor, dj_set)
    if dj_set.image is None:
        return
    delete_set_image_files(dj_set.image)
    dj_set.image = None
    db.commit()
    logger.info(f"dj sets: removed set {set_id}'s cover image")


@router.get("/sets/{set_id}/image")
def get_set_image(
    set_id: int,
    thumbnail: bool = False,
    key: str | None = None,
    actor: DjActor | None = Depends(optional_dj_actor),
    db: Session = Depends(get_db),
) -> FileResponse:
    """
    A set's cover image, or its thumbnail. The site adds ?v=<image id> so each upload gets
    its own url, which is why a public one can be cached for good. A private one isn't
    kept by shared caches.

    Args:
        set_id: The set's id.
        thumbnail: Serve the thumbnail (about 400 px) instead, if there is one.
        key: A private set's access key, for an <img> that can't send a login.
        actor: The admin or a dj, from an optional login.
        db: Database session.

    Returns:
        FileResponse: The image.

    Raises:
        HTTPException: 404 if there's no such set, it's private to someone else, it has no
            image, or the file's missing.
    """
    dj_set = get_any_set(db, set_id)
    check_can_see(dj_set, actor, key)
    image = dj_set.image
    if image is None:
        raise HTTPException(status_code=404, detail=f"dj set {set_id} has no cover image")
    relative_path = image.thumbnail_path if thumbnail and image.thumbnail_path else image.file_path
    path = set_images_dir() / relative_path
    if not path.exists():
        logger.error(f"dj sets: set {set_id}'s cover image is missing at {path}")
        raise HTTPException(
            status_code=404,
            detail=f"dj set {set_id}'s cover image is missing on the pi -- upload it again from the DJ admin page",
        )
    cache_control = PRIVATE_SET_IMAGE_CACHE_CONTROL if dj_set.is_private else SET_IMAGE_CACHE_CONTROL
    return FileResponse(path, media_type=image.mime_type, headers={"Cache-Control": cache_control})

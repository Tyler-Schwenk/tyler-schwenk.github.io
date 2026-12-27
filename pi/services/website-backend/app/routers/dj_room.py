"""
DJ room router -- who's in each of the opium den's live rooms during a live set.

Every dj on air has their own live room, named for their mount (app/dj_stream.py), and
every request here says which room it's about. A room shows a little character for
everyone in it, standing under the set's loudness trace with their chat name over their
head. It's only open while its stream's live, and only people in it can listen. A browser picks a name and a look (one of the
free characters, or a photo it uploads) to come in, then checks in with them every few
seconds while its page is up (POST /dj/room) and gets the room back. Its stream comes in
too: /dj/live carries its room, its listener id (the hashed owner key) and its name and look, and
keep_listener_in_room checks it in from those as the stream starts and keeps it in while
it plays, so pressing play anywhere (the lock screen included) comes straight in, and
someone listening with their phone locked is still on the stage. Without a name and a
look, the stream won't play. Anyone heard from neither way drops out (app/dj_room.py).
GET /dj/room shows who's in without coming in, so the way in can grey out the characters
that are taken.
Coming in also claims the name for the set the same way sending a chat message does, so
nobody can take it out from under you before you've said anything.

Every stay is saved as a visit (dj_room_visits with its room, plus dj_room_visit_photos for
a photo), so a recorded set's page can show who was in its room at each point as it replays
(GET /dj/sets/{id}/people, routers/dj.py). The admin can list and remove uploaded photos.
"""

import logging
from dataclasses import asdict
from pathlib import Path

from app.config import settings
from app.database import SessionLocal, get_db
from app.dependencies import require_admin
from app.dj_room import (
    CheckIn,
    RoomFullError,
    RoomLookTakenError,
    RoomNameTakenError,
    UnknownListenerError,
    hash_key,
)
from app.dj_stream import LiveStream, watcher
from app.image_utils import delete_photo_files, store_photo
from app.models import DenMember, DjRoomPhoto, DjRoomVisit, DjRoomVisitPhoto
from app.models.dj import author_id
from app.moderation import (
    BANNED_DETAIL,
    BLOCKED_WORD_DETAIL,
    check_not_banned,
    check_words,
    is_banned,
)
from app.rate_limit import limiter
from app.routers.dj_chat import claim_nickname, claim_nickname_hashed, require_live_stream, utc_now
from app.schemas import (
    MAX_DJ_CHAT_OWNER_KEY_LENGTH,
    MAX_DJ_ROOM_NAME_LENGTH,
    MIN_DJ_CHAT_OWNER_KEY_LENGTH,
    DjRoom,
    DjRoomCheckIn,
    DjRoomLeave,
    DjRoomPerson,
    DjRoomPhotoRead,
)
from app.word_filter import has_blocked_word
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dj/room", tags=["DJ"])

# per visitor IP. a check-in every 15 s is 4 a minute, so this leaves room for a few
# people on one network and name changes, not for hammering the pi
ROOM_CHECK_IN_RATE_LIMIT = "30/minute"
# per visitor IP. enough to try a few pictures, not to fill the ssd
ROOM_PHOTO_RATE_LIMIT = "6/minute;30/hour"
# a phone photo is a few MB. the room only ever shows its thumbnail
MAX_ROOM_PHOTO_BYTES = 15 * 1024 * 1024
BYTES_PER_MB = 1024 * 1024
ROOM_PHOTOS_SUBDIR = "room-photos"
# the site asks for a photo by its id, and ids are never reused, so a url never changes
ROOM_PHOTO_CACHE_CONTROL = "public, max-age=31536000, immutable"
# the admin list shows this many of the latest uploads
MAX_LISTED_ROOM_PHOTOS = 200
ALL_OFF_AIR_DETAIL = "every room's closed while nobody's on air -- they open when the next set starts"
NOT_IN_ROOM_DETAIL = "come into the live room first (pick a name and who you'll be) -- then hit play"


class ListenerRefusedError(Exception):
    """The stream won't play for this listener. The message says why, and what to do."""


def name_taken_detail(nickname: str) -> str:
    """
    What to tell someone whose name someone else in the room has.

    Args:
        nickname: The name.

    Returns:
        str: The reason, with what to do.
    """
    return f"someone in the room is already called {nickname} -- pick another name"


def room_photos_dir() -> Path:
    """
    Where room photos are kept.

    Returns:
        Path: DJ_SETS_DIR/room-photos.
    """
    return Path(settings.DJ_SETS_DIR) / ROOM_PHOTOS_SUBDIR


def require_any_live() -> None:
    """
    Turns requests away while nobody's on air, since every room's closed then.

    Raises:
        HTTPException: 409 with nobody on air.
    """
    if not watcher.live:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=ALL_OFF_AIR_DETAIL)


def current_room(stream: LiveStream | None) -> DjRoom:
    """
    A room as the page shows it.

    Args:
        stream: The room's live stream, None when it's off air (then nobody's in).

    Returns:
        DjRoom: Everyone in it, in arrival order.
    """
    if stream is None:
        return DjRoom(people=[])
    return DjRoom(
        people=[
            DjRoomPerson(
                nickname=person.nickname, avatar=person.avatar, photo_id=person.photo_id, author_id=author_id(person.key)
            )
            for person in stream.people.people()
        ]
    )


def owns_photo(db: Session, photo_id: int, key_hash: str) -> bool:
    """
    Whether a photo exists and belongs to this browser.

    Args:
        db: Database session.
        photo_id: The photo.
        key_hash: The browser's hashed owner key.

    Returns:
        bool: It's there (not removed by the admin) and theirs.
    """
    photo = db.get(DjRoomPhoto, photo_id)
    return photo is not None and photo.owner_key_hash == key_hash


def check_own_photo(db: Session, photo_id: int, key_hash: str) -> None:
    """
    Makes sure a photo someone's coming in as exists and is theirs.

    Args:
        db: Database session.
        photo_id: The photo.
        key_hash: The browser's hashed owner key.

    Raises:
        HTTPException: 403 if it's gone (the admin removed it) or someone else's.
    """
    if not owns_photo(db, photo_id, key_hash):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="that picture's not available any more -- pick a character or upload another",
        )


def check_listener_in(
    db: Session, stream: LiveStream, listener_id: str, nickname: str, avatar: int | None, photo_id: int | None
) -> CheckIn:
    """
    Keeps a listener in a room because its stream is playing for them, bringing them back as
    they were if they'd stepped out, or else checking them in from the name and look on
    their stream's url, like a check-in from the room's page. It's more forgiving about
    the look than a page check-in, since there's no form in front of them: a character
    someone else has now gets them a free one, and a removed picture a free character
    (the room's page asks them to pick again next time it's open).

    Args:
        db: Database session, for the name claim and the picture check.
        stream: The room's live stream.
        listener_id: Their listener id, the hashed owner key.
        nickname: Their chat name, already squashed onto one line, or "".
        avatar: The character they picked, or None.
        photo_id: The picture they picked, or None.

    Returns:
        CheckIn: The person, and whether they need a new visit row.

    Raises:
        ListenerRefusedError: No name or no look, a blocked word in the name, they're
            banned, or someone else has the name this set.
        RoomFullError: The room's full, so they can listen but aren't on the stage.
    """
    room = stream.people
    try:
        return room.touch(listener_id)
    except UnknownListenerError:
        pass
    if not nickname or (avatar is None and photo_id is None):
        raise ListenerRefusedError(NOT_IN_ROOM_DETAIL)
    if is_banned(db, listener_id):
        raise ListenerRefusedError(BANNED_DETAIL)
    if has_blocked_word(nickname):
        raise ListenerRefusedError(BLOCKED_WORD_DETAIL)
    if photo_id is not None and not owns_photo(db, photo_id, listener_id):
        photo_id = None
    try:
        claim_nickname_hashed(db, stream, nickname, listener_id)
    except HTTPException as err:
        raise ListenerRefusedError(str(err.detail)) from err
    db.commit()
    try:
        return room.check_in(nickname, listener_id, avatar, photo_id)
    except RoomNameTakenError as err:
        raise ListenerRefusedError(name_taken_detail(nickname)) from err
    except RoomLookTakenError:
        return room.check_in(nickname, listener_id, None, photo_id)


def keep_listener_in_room(
    stream: LiveStream, listener_id: str, nickname: str, avatar: int | None, photo_id: int | None
) -> str | None:
    """
    check_listener_in, saved to their visit like a check-in, for the /dj/live relay: it
    calls this as the stream starts and every few seconds while it sends audio. Opens its
    own db session, since the relay's async and runs this in the threadpool.

    Args:
        stream: The room's live stream.
        listener_id: Their listener id, the hashed owner key.
        nickname: Their chat name from the stream's url, already on one line, or "".
        avatar: The character from the url, or None.
        photo_id: The picture from the url, or None.

    Returns:
        str | None: Why the stream shouldn't play for them, or None when it should. A
            full room, or a failure saving their visit, still lets them listen.

    Side effects:
        Updates the live room, their name claim and their dj_room_visits row.
    """
    db = SessionLocal()
    try:
        record_visit(db, stream.room, check_listener_in(db, stream, listener_id, nickname, avatar, photo_id))
    except ListenerRefusedError as err:
        return str(err)
    except RoomFullError:
        logger.warning("dj room: full, a listener's stream couldn't bring them in")
    except Exception:
        # they still get the stream; only the stage and the replay miss them
        logger.exception("dj room: couldn't keep a listener in the room from their stream")
        db.rollback()
    finally:
        db.close()
    return None


def record_visit(db: Session, room: str, check_in: CheckIn) -> None:
    """
    Saves a check-in to the person's visit: a new row (and its photo, if they're one)
    when they've just come in or changed their name or look, otherwise their visit's
    last_seen_at moves up to now. Commits.

    Args:
        db: Database session.
        room: The live room's name.
        check_in: What the check-in did.

    Side effects:
        Inserts or updates dj_room_visits (and dj_room_visit_photos) rows, and sets the
        person's visit_id on a new one.
    """
    now = utc_now()
    person = check_in.person
    visit = None if check_in.new_visit or person.visit_id is None else db.get(DjRoomVisit, person.visit_id)
    if visit is not None:
        visit.last_seen_at = now
        db.commit()
        return
    visit = DjRoomVisit(
        nickname=person.nickname, avatar=person.avatar, room=room, author_key_hash=person.key, joined_at=now, last_seen_at=now
    )
    db.add(visit)
    db.flush()
    if person.photo_id is not None:
        db.add(DjRoomVisitPhoto(visit_id=visit.id, photo_id=person.photo_id))
    db.commit()
    person.visit_id = visit.id


@router.get("", response_model=DjRoom)
async def get_room(room: str = Query(..., max_length=MAX_DJ_ROOM_NAME_LENGTH)) -> DjRoom:
    """
    Who's in a room right now, without coming in: for the way in, to show which
    characters are taken. Empty off air.

    Args:
        room: The room's name.

    Returns:
        DjRoom: Everyone in it, in arrival order.
    """
    return current_room(watcher.stream(room))


@router.post("", response_model=DjRoom)
@limiter.limit(ROOM_CHECK_IN_RATE_LIMIT)
def check_in(request: Request, check_in: DjRoomCheckIn, db: Session = Depends(get_db)) -> DjRoom:
    """
    Puts this browser in a room under its name and look (or keeps it there), saves it
    to their visit, and returns the room.

    Args:
        request: Incoming request (the rate limiter keys on its IP).
        check_in: The room, the chat name, the look asked for, and the browser's owner key.
        db: Database session, for claiming the name, checking the photo and saving the visit.

    Returns:
        DjRoom: Everyone in the room, this browser included.

    Raises:
        HTTPException: 409 when the room's off air; 403 when someone else has the name (in
            the room, or this set's chat) or the character, the photo's gone or not
            theirs, or they're banned; 422 for a blocked word in the name; 503 when the room's full; 429 past the rate limit.
    """
    stream = require_live_stream(check_in.room)
    key = hash_key(check_in.owner_key)
    check_not_banned(db, key)
    check_words(check_in.nickname)
    if check_in.photo_id is not None:
        check_own_photo(db, check_in.photo_id, key)
    claim_nickname(db, stream, check_in.nickname, check_in.owner_key)
    db.commit()
    try:
        result = stream.people.check_in(check_in.nickname, key, check_in.avatar, check_in.photo_id)
    except RoomNameTakenError as err:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=name_taken_detail(check_in.nickname)) from err
    except RoomLookTakenError as err:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="someone in the room just took that character -- pick another one",
        ) from err
    except RoomFullError as err:
        logger.warning("dj room: full, turned someone away")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="the room's full right now -- you can still listen from the live section",
        ) from err
    record_visit(db, stream.room, result)
    return current_room(stream)


@router.post("/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave(leave: DjRoomLeave, db: Session = Depends(get_db)) -> None:
    """
    Takes this browser out of a room right away, for when the page closes, instead of
    waiting for its check-ins to time out. Their visit ends now. Does nothing once the
    room's off air (it emptied with its set).

    Args:
        leave: The browser's owner key and the room.
        db: Database session, for ending the visit.
    """
    stream = watcher.stream(leave.room)
    if stream is None:
        return
    person = stream.people.leave(hash_key(leave.owner_key))
    if person is None or person.visit_id is None:
        return
    visit = db.get(DjRoomVisit, person.visit_id)
    if visit is not None:
        visit.last_seen_at = utc_now()
        db.commit()


@router.post("/photos", response_model=DjRoomPhotoRead, status_code=status.HTTP_201_CREATED)
@limiter.limit(ROOM_PHOTO_RATE_LIMIT)
def upload_photo(
    request: Request,
    file: UploadFile = File(...),
    owner_key: str = Form(..., min_length=MIN_DJ_CHAT_OWNER_KEY_LENGTH, max_length=MAX_DJ_CHAT_OWNER_KEY_LENGTH),
    db: Session = Depends(get_db),
) -> DjRoomPhoto:
    """
    Uploads a picture to stand in a room as, instead of a character. Only while someone's live.
    HEIC and sideways phone photos get converted like gallery uploads. Coming in as it is
    a separate check-in with its id.

    Args:
        request: Incoming request (the rate limiter keys on its IP).
        file: The image.
        owner_key: The uploading browser's secret key, which owns the photo.
        db: Database session.

    Returns:
        DjRoomPhoto: The stored photo, with its id.

    Raises:
        HTTPException: 409 with nobody on air, 413 if it's too big, 400 if it isn't an image, 429
            past the rate limit.

    Side effects:
        Saves the image and a thumbnail under DJ_SETS_DIR/room-photos.
    """
    require_any_live()
    key_hash = hash_key(owner_key)
    check_not_banned(db, key_hash)
    photo = save_room_photo(db, file, key_hash)
    db.commit()
    db.refresh(photo)
    logger.info(f"dj room: new photo {photo.id}")
    return photo


def save_room_photo(db: Session, file: UploadFile, key_hash: str) -> DjRoomPhoto:
    """
    Saves an uploaded picture for someone to stand in the rooms as. The caller commits.

    Args:
        db: Database session.
        file: The image.
        key_hash: The hashed owner key it belongs to.

    Returns:
        DjRoomPhoto: The photo, with its id.

    Raises:
        HTTPException: 413 if it's too big, 400 if it isn't an image.

    Side effects:
        Saves the image and a thumbnail under DJ_SETS_DIR/room-photos.
    """
    content = file.file.read(MAX_ROOM_PHOTO_BYTES + 1)
    if len(content) > MAX_ROOM_PHOTO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"that picture's over {MAX_ROOM_PHOTO_BYTES // BYTES_PER_MB} MB -- pick a smaller one",
        )
    stored = store_photo(room_photos_dir(), "photos", content, file.filename or "photo")
    fields = asdict(stored)
    # the photo row has no column for it
    fields.pop("file_size")
    photo = DjRoomPhoto(**fields, owner_key_hash=key_hash, created_at=utc_now())
    db.add(photo)
    db.flush()
    return photo


def remove_room_photo(db: Session, photo: DjRoomPhoto) -> None:
    """
    Takes a photo off whoever's standing in as it, off the member it's the picture of, out
    of every replay, and off the disk. The caller commits.

    Args:
        db: Database session.
        photo: The photo.
    """
    db.query(DjRoomVisitPhoto).filter(DjRoomVisitPhoto.photo_id == photo.id).delete()
    db.query(DenMember).filter(DenMember.photo_id == photo.id).update({DenMember.photo_id: None})
    delete_photo_files(room_photos_dir(), photo.file_path, photo.thumbnail_path)
    for stream in watcher.streams.values():
        stream.people.drop_photo(photo.id)
    db.delete(photo)


@router.get("/photos/{photo_id}")
def get_photo(photo_id: int, db: Session = Depends(get_db)) -> FileResponse:
    """
    A room photo's thumbnail (or the full image if there's no thumbnail), cached for good.

    Args:
        photo_id: The photo.
        db: Database session.

    Returns:
        FileResponse: The image.

    Raises:
        HTTPException: 404 if there's no such photo (or it's been removed), or its file's missing.
    """
    photo = db.get(DjRoomPhoto, photo_id)
    if photo is None:
        raise HTTPException(status_code=404, detail=f"no room photo with id {photo_id}")
    path = room_photos_dir() / (photo.thumbnail_path or photo.file_path)
    if not path.exists():
        logger.error(f"dj room: photo {photo_id} is missing at {path}")
        raise HTTPException(status_code=404, detail=f"room photo {photo_id}'s file is missing on the pi")
    return FileResponse(path, media_type=photo.mime_type, headers={"Cache-Control": ROOM_PHOTO_CACHE_CONTROL})


@router.get("/photos", response_model=list[DjRoomPhotoRead], dependencies=[Depends(require_admin)])
def list_photos(db: Session = Depends(get_db)) -> list[DjRoomPhoto]:
    """
    The latest uploaded room photos, newest first (admin only), for removing any that
    shouldn't be up.

    Args:
        db: Database session.

    Returns:
        list[DjRoomPhoto]: Up to MAX_LISTED_ROOM_PHOTOS of them.
    """
    return db.query(DjRoomPhoto).order_by(DjRoomPhoto.id.desc()).limit(MAX_LISTED_ROOM_PHOTOS).all()


@router.delete("/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_photo(photo_id: int, db: Session = Depends(get_db)) -> None:
    """
    Removes a room photo (admin only): off whoever's standing in as it now, out of every
    replay (those stays show a character instead), and off the disk.

    Args:
        photo_id: The photo.
        db: Database session.

    Raises:
        HTTPException: 401 without a valid admin token, 404 if there's no such photo.
    """
    photo = db.get(DjRoomPhoto, photo_id)
    if photo is None:
        raise HTTPException(status_code=404, detail=f"no room photo with id {photo_id}")
    remove_room_photo(db, photo)
    db.commit()
    logger.info(f"dj room: removed photo {photo_id}")

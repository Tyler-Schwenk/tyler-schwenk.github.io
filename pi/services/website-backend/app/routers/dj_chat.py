"""
DJ chat router -- the chat in each of the opium den's live rooms.

Every dj on air has their own room (named for their mount, app/dj_stream.py), and each
room has its own chat. Anonymous like the public square: chatters pick a nickname, nothing
else. During a live session, a nickname belongs to the browser that first sends with it in
that room (its random owner_key, kept in localStorage), so two people can't chat as the
same name at once. The next session starts with every name free again. Anyone can read a
room's recent messages; sending only works while its stream's live, so the chat is a room
that opens with the set instead of an always-on board for spam to collect in. The page
polls GET /dj/chat?room= for the whole recent room (it's small), so a message the admin
deletes disappears for everyone on the next poll.
"""

import hashlib
import logging
from datetime import UTC, datetime, timedelta

from app.database import get_db
from app.dependencies import require_admin
from app.dj_stream import LiveStream, watcher
from app.models import DjChatMessage, DjChatName
from app.moderation import check_not_banned, check_words
from app.rate_limit import limiter
from app.schemas import MAX_DJ_ROOM_NAME_LENGTH, DjChatMessageCreate, DjChatMessageRead
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dj/chat", tags=["DJ"])

# how far back the room's chat reaches. long enough to cover a long set and a break,
# short enough that tomorrow's set starts with an empty room
CHAT_HISTORY_WINDOW = timedelta(hours=6)
# most messages one read returns. the room shows the latest, older ones drop off
MAX_CHAT_MESSAGES = 100
# per visitor IP. plenty for chatting, too few to flood the room
CHAT_SEND_RATE_LIMIT = "8/minute;120/hour"


def utc_now() -> datetime:
    """
    The current time as naive UTC, like every other time in the database.

    Returns:
        datetime: Now, without tzinfo.
    """
    return datetime.now(UTC).replace(tzinfo=None)


def off_air_detail(room: str) -> str:
    """
    What to tell someone using a live room that's closed.

    Args:
        room: The room's name.

    Returns:
        str: The reason, with what to do.
    """
    return f"the {room} room's closed while nobody's on air there -- it opens when they're next on"


def require_live_stream(room: str) -> LiveStream:
    """
    A live room's stream, for requests that only work while it's on air.

    Args:
        room: The room's name.

    Returns:
        LiveStream: The stream.

    Raises:
        HTTPException: 409 while that room's off air.
    """
    stream = watcher.stream(room)
    if stream is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=off_air_detail(room))
    return stream


def hash_owner_key(owner_key: str) -> str:
    """
    Hashes a browser's owner key for storing, so the table never holds a usable key.

    Args:
        owner_key: The browser's secret key.

    Returns:
        str: sha256 hex digest.
    """
    return hashlib.sha256(owner_key.encode()).hexdigest()


def claim_nickname(db: Session, stream: LiveStream, nickname: str, owner_key: str) -> None:
    """
    Makes sure this browser may chat as this name in a room's current live session,
    claiming it if nobody has yet this session (see claim_nickname_hashed).

    Args:
        db: Database session.
        stream: The live room's stream.
        nickname: The name, already trimmed.
        owner_key: The sending browser's secret key.

    Raises:
        HTTPException: 403 if another browser holds the name this session (ignoring case).
    """
    claim_nickname_hashed(db, stream, nickname, hash_owner_key(owner_key))


def claim_nickname_hashed(db: Session, stream: LiveStream, nickname: str, key_hash: str) -> None:
    """
    claim_nickname for a caller that only has the hashed owner key, like the live stream
    checking its listener in from their listener id. A session is a stream's start time,
    so each live room holds its own names. Claims from sessions no longer on air are
    cleared out along the way. Changes are added to the db session and saved with the
    caller's commit.

    Args:
        db: Database session.
        stream: The live room's stream.
        nickname: The name, already trimmed.
        key_hash: The browser's hashed owner key (hash_owner_key).

    Raises:
        HTTPException: 403 if another browser holds the name this session (ignoring case).
    """
    session_started_at = stream.started_at
    if session_started_at is None:
        # icecast gave no readable start time, so there's no session to hold names in
        logger.warning(f"dj chat: no session start time from icecast for {stream.room}, not checking chat names")
        return
    live_sessions = [live.started_at for live in watcher.streams.values() if live.started_at is not None]
    db.query(DjChatName).filter(DjChatName.session_started_at.not_in(live_sessions)).delete()
    name_key = nickname.lower()
    claim = (
        db.query(DjChatName)
        .filter(DjChatName.session_started_at == session_started_at, DjChatName.name_key == name_key)
        .first()
    )
    if claim is None:
        db.add(DjChatName(session_started_at=session_started_at, name_key=name_key, owner_key_hash=key_hash, created_at=utc_now()))
        return
    if claim.owner_key_hash != key_hash:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"someone else is already chatting as {nickname} this set -- pick another name",
        )


@router.get("", response_model=list[DjChatMessageRead])
def list_messages(
    room: str = Query(..., max_length=MAX_DJ_ROOM_NAME_LENGTH),
    db: Session = Depends(get_db),
) -> list[DjChatMessage]:
    """
    A live room's recent chat, oldest first, on air or not. Cheap enough to poll every few seconds.

    Args:
        room: The room's name.
        db: Database session.

    Returns:
        list[DjChatMessage]: The room's latest MAX_CHAT_MESSAGES from the last CHAT_HISTORY_WINDOW.
    """
    latest = (
        db.query(DjChatMessage)
        .filter(DjChatMessage.room == room, DjChatMessage.created_at >= utc_now() - CHAT_HISTORY_WINDOW)
        .order_by(DjChatMessage.id.desc())
        .limit(MAX_CHAT_MESSAGES)
        .all()
    )
    return list(reversed(latest))


@router.post("", response_model=DjChatMessageRead, status_code=status.HTTP_201_CREATED)
@limiter.limit(CHAT_SEND_RATE_LIMIT)
def send_message(request: Request, message: DjChatMessageCreate, db: Session = Depends(get_db)) -> DjChatMessage:
    """
    Sends a chat message to a live room. Only while its stream's on.

    Args:
        request: Incoming request (the rate limiter keys on its IP).
        message: Nickname and message, already trimmed onto one line, and the room.
        db: Database session.

    Returns:
        DjChatMessage: The stored message, with its id and time.

    Raises:
        HTTPException: 409 when the room's off air, 403 when they're banned or the name
            belongs to another browser, 422 for a blocked word, 429 past the rate limit.
    """
    stream = require_live_stream(message.room)
    key_hash = hash_owner_key(message.owner_key)
    check_not_banned(db, key_hash)
    check_words(message.nickname, message.content)
    claim_nickname_hashed(db, stream, message.nickname, key_hash)
    row = DjChatMessage(
        nickname=message.nickname, content=message.content, room=stream.room, author_key_hash=key_hash, created_at=utc_now()
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{message_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_message(message_id: int, db: Session = Depends(get_db)) -> None:
    """
    Deletes a chat message (admin only). It disappears for everyone on their next poll.

    Args:
        message_id: The message's id.
        db: Database session.

    Raises:
        HTTPException: 401 without a valid admin token, 404 if there's no such message.
    """
    row = db.get(DjChatMessage, message_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"no chat message with id {message_id}")
    db.delete(row)
    db.commit()
    logger.info(f"dj chat: deleted message {message_id} from {row.nickname!r}")

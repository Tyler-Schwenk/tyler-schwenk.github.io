"""
DJ moderation router -- reporting a message or a person in the live rooms, and Tyler
dealing with it on the DJ admin page: ban them, or dismiss it. Deleting a message or a
picture is where those live (routers/dj_chat.py, routers/dj_room.py).

A ban is on a hashed owner key (app/dj_room.py), so it's one browser for someone chatting
from the site, and every phone for a member, whose key goes with their account.
"""

import logging

from app.database import get_db
from app.dependencies import require_admin
from app.dj_guest_email import report_notice, send_quietly
from app.dj_stream import watcher
from app.kiln_firings import utc_now_naive
from app.models import DjBan, DjChatMessage, DjReport, DjRoomPhoto
from app.models.dj import author_id
from app.moderation import is_banned
from app.rate_limit import limiter
from app.schemas import DjBanRead, DjReportCreate, DjReportRead
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dj", tags=["DJ"])

# per visitor IP. each one emails Tyler
REPORT_RATE_LIMIT = "5/minute;20/hour"
# the admin's list shows this many of the latest
MAX_LISTED_REPORTS = 200


def _reported_message(db: Session, message_id: int) -> dict:
    """
    What a report keeps about a chat message.

    Args:
        db: Database session.
        message_id: The message.

    Returns:
        dict: DjReport fields.

    Raises:
        HTTPException: 404 if it's gone.
    """
    message = db.get(DjChatMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="that message has already been deleted")
    return {
        "message_id": message.id,
        "nickname": message.nickname,
        "content": message.content,
        "room": message.room,
        "author_key_hash": message.author_key_hash,
    }


def _reported_person(room: str | None, reported_id: str | None) -> dict:
    """
    What a report keeps about someone in a live room.

    Args:
        room: The room's name.
        reported_id: Their author id.

    Returns:
        dict: DjReport fields.

    Raises:
        HTTPException: 404 if nobody by that id is in the room.
    """
    stream = watcher.stream(room) if room else None
    people = stream.people.people() if stream is not None else []
    person = next((person for person in people if author_id(person.key) == reported_id), None)
    if person is None:
        raise HTTPException(status_code=404, detail="they've left the room -- report one of their messages instead")
    return {"nickname": person.nickname, "photo_id": person.photo_id, "room": room, "author_key_hash": person.key}


def _if_still_there(db: Session, model: type[DjChatMessage] | type[DjRoomPhoto], row_id: int | None) -> int | None:
    """the id, or None once what it points at has been deleted."""
    return row_id if row_id is not None and db.get(model, row_id) is not None else None


def _report_read(db: Session, report: DjReport) -> DjReportRead:
    """a report the way the admin page lists it."""
    key_hash = report.author_key_hash
    return DjReportRead(
        id=report.id,
        message_id=_if_still_there(db, DjChatMessage, report.message_id),
        nickname=report.nickname,
        content=report.content,
        photo_id=_if_still_there(db, DjRoomPhoto, report.photo_id),
        room=report.room,
        reason=report.reason,
        note=report.note,
        created_at=report.created_at,
        can_ban=key_hash is not None,
        is_banned=key_hash is not None and is_banned(db, key_hash),
    )


def _get_report(db: Session, report_id: int) -> DjReport:
    """the report, or a 404."""
    report = db.get(DjReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail=f"no report {report_id} -- reload the list")
    return report


@router.post("/reports", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(REPORT_RATE_LIMIT)
def report(
    request: Request,
    created: DjReportCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> None:
    """
    Reports a chat message, or someone in a live room. Anyone can.

    Args:
        request: Incoming request (the rate limiter keys on its IP).
        created: What or who, and why.
        background_tasks: Where the email to Tyler is queued.
        db: Database session.

    Raises:
        HTTPException: 404 if the message or person's gone, 429 past the rate limit.

    Side effects:
        Emails DJ_GUEST_REQUEST_EMAIL when that's set.
    """
    if created.message_id is not None:
        about = _reported_message(db, created.message_id)
    else:
        about = _reported_person(created.room, created.author_id)
    row = DjReport(**about, reason=created.reason, note=created.note, created_at=utc_now_naive())
    db.add(row)
    db.commit()
    logger.info(f"dj moderation: report {row.id} about {row.nickname!r} ({row.reason})")
    background_tasks.add_task(send_quietly, report_notice(row))


@router.get("/reports", response_model=list[DjReportRead], dependencies=[Depends(require_admin)])
def list_reports(db: Session = Depends(get_db)) -> list[DjReportRead]:
    """
    The latest reports, newest first (admin only).

    Args:
        db: Database session.

    Returns:
        list[DjReportRead]: Up to MAX_LISTED_REPORTS of them.
    """
    reports = db.query(DjReport).order_by(DjReport.id.desc()).limit(MAX_LISTED_REPORTS)
    return [_report_read(db, row) for row in reports]


@router.delete("/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def dismiss_report(report_id: int, db: Session = Depends(get_db)) -> None:
    """Takes a report off the list, once it's dealt with (admin only)."""
    db.delete(_get_report(db, report_id))
    db.commit()


@router.post("/reports/{report_id}/ban", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def ban_reported(report_id: int, db: Session = Depends(get_db)) -> None:
    """
    Bans whoever a report's about from every room and the chat, and takes them out of any
    they're in (admin only). Their messages stay until they're deleted.

    Args:
        report_id: The report.
        db: Database session.

    Raises:
        HTTPException: 404 if there's no such report, 409 if the message is from before
            who sent it was kept.
    """
    row = _get_report(db, report_id)
    key_hash = row.author_key_hash
    if key_hash is None:
        raise HTTPException(status_code=409, detail="that message is too old to tell who sent it -- delete it instead")
    if not is_banned(db, key_hash):
        db.add(DjBan(owner_key_hash=key_hash, nickname=row.nickname, created_at=utc_now_naive()))
        db.commit()
    for stream in watcher.streams.values():
        stream.people.kick(key_hash)
    logger.info(f"dj moderation: banned {row.nickname!r}")


@router.get("/bans", response_model=list[DjBanRead], dependencies=[Depends(require_admin)])
def list_bans(db: Session = Depends(get_db)) -> list[DjBan]:
    """Everyone who's banned, newest first (admin only)."""
    return db.query(DjBan).order_by(DjBan.id.desc()).all()


@router.delete("/bans/{ban_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def lift_ban(ban_id: int, db: Session = Depends(get_db)) -> None:
    """Lets someone back in (admin only)."""
    ban = db.get(DjBan, ban_id)
    if ban is None:
        raise HTTPException(status_code=404, detail=f"no ban {ban_id} -- reload the list")
    db.delete(ban)
    db.commit()

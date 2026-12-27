"""Who's banned from the live rooms, and turning away blocked words. Reports and the admin's side are in routers/dj_moderation.py."""

from app.models import DjBan
from app.word_filter import has_blocked_word
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

BANNED_DETAIL = "you've been banned from the den's rooms and chat -- the about page has where to write if that's a mistake"
BLOCKED_WORD_DETAIL = "that's got a word in it that's not ok here -- try saying it another way"


def is_banned(db: Session, key_hash: str) -> bool:
    """
    Says whether a browser or member is banned.

    Args:
        db: Database session.
        key_hash: Their hashed owner key.

    Returns:
        bool: True if they can't chat or come in.
    """
    return db.query(DjBan.id).filter(DjBan.owner_key_hash == key_hash).first() is not None


def check_not_banned(db: Session, key_hash: str) -> None:
    """
    Turns away anyone who's banned.

    Args:
        db: Database session.
        key_hash: Their hashed owner key.

    Raises:
        HTTPException: 403 if they're banned.
    """
    if is_banned(db, key_hash):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=BANNED_DETAIL)


def check_words(*texts: str) -> None:
    """
    Turns away a name or message with a blocked word in it.

    Args:
        texts: What they typed.

    Raises:
        HTTPException: 422 if any has one.
    """
    if any(has_blocked_word(text) for text in texts):
        raise HTTPException(status_code=422, detail=BLOCKED_WORD_DETAIL)

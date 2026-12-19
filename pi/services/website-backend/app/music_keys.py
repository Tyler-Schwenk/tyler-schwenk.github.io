"""
The key in a member's audio and art urls, since an <audio> or <img> can't send a login.

It's an hmac of their id with JWT_SECRET, so it can't be guessed, and turning the member
off turns their urls off too.
"""

import hashlib
import hmac

from app.config import settings
from app.database import get_db
from app.models import MusicMember
from fastapi import Depends, HTTPException, Query, status
from sqlalchemy.orm import Session


def media_key(member_id: int) -> str:
    digest = hmac.new(settings.JWT_SECRET.encode(), f"music-media:{member_id}".encode(), hashlib.sha256).hexdigest()
    return f"{member_id}-{digest}"


def require_media_key(key: str = Query(...), db: Session = Depends(get_db)) -> None:
    """Lets an audio or art request through if its ?key= is an active member's."""
    member_id = key.partition("-")[0]
    good = member_id.isascii() and member_id.isdigit() and hmac.compare_digest(key.encode(), media_key(int(member_id)).encode())
    member = db.get(MusicMember, int(member_id)) if good else None
    if member is None or not member.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="this link's key is no good -- open the library and log in again")

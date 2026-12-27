"""
Den push router -- phones with the app saying which djs' live alerts they want. No account
needed: a phone is known by its push token, which is random and only it has. The alerts
themselves are sent by hand with the emails (routers/dj_alerts.py).
"""

import logging

from app.database import get_db
from app.dependencies import optional_member
from app.kiln_firings import utc_now_naive
from app.models import DenMember, DenPushDevice, DenPushFollow, DjGuest
from app.rate_limit import limiter
from app.schemas import DenPushSettings, DenPushToken
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/den/push", tags=["Den"])

# per visitor IP. the app sends this on every start and every follow
REGISTER_RATE_LIMIT = "30/minute;300/hour"


@router.put("", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(REGISTER_RATE_LIMIT)
def save_push_settings(
    request: Request,
    settings: DenPushSettings,
    member: DenMember | None = Depends(optional_member),
    db: Session = Depends(get_db),
) -> None:
    """
    Saves what a phone wants alerts for, replacing what it had. Logged in, it's also where
    that member hears about their dj account.

    Args:
        request: Incoming request (the rate limiter keys on its IP).
        settings: The phone's token, and every dj or a list of them. Djs that are gone are skipped.
        member: Who's logged in on it, if anyone.
        db: Database session.
    """
    device = db.query(DenPushDevice).filter(DenPushDevice.token == settings.token).first()
    if device is None:
        device = DenPushDevice(token=settings.token, created_at=utc_now_naive())
        db.add(device)
    device.all_djs = settings.all_djs
    device.member_id = member.id if member is not None else None
    wanted = {id_ for (id_,) in db.query(DjGuest.id).filter(DjGuest.id.in_(settings.dj_ids), DjGuest.approved_at.is_not(None))}
    kept = [follow for follow in device.follows if follow.guest_id in wanted]
    added = wanted - {follow.guest_id for follow in kept}
    device.follows = [*kept, *(DenPushFollow(guest_id=guest_id) for guest_id in added)]
    db.commit()


@router.post("/off", status_code=status.HTTP_204_NO_CONTENT)
def turn_push_off(device: DenPushToken, db: Session = Depends(get_db)) -> None:
    """
    Forgets a phone, so it gets nothing more. Does nothing if it's already gone.

    Args:
        device: The phone's token.
        db: Database session.
    """
    row = db.query(DenPushDevice).filter(DenPushDevice.token == device.token).first()
    if row is None:
        return
    db.delete(row)
    db.commit()

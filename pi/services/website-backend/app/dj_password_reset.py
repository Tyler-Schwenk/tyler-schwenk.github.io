"""
Reset links for a dj who forgot their login password.

A link carries a signed token (a JWT with its own scope, so it's never a login: every
login check turns away scopes it doesn't know). It's good for RESET_TOKEN_LIFETIME_MIN,
and it holds a fingerprint of the dj's password hash as it was when the link was made,
so it stops working the moment the password changes: using it once spends it, and so
does Tyler resetting the password or the dj changing it in their booth. No table needed.
"""

import hashlib
from datetime import UTC, datetime, timedelta

import jwt
from app.config import settings
from app.models import DjGuest
from sqlalchemy.orm import Session

# what the token's scope says, so nothing mistakes it for a login
RESET_TOKEN_SCOPE = "dj-password-reset"
# long enough to find the email and click it, short enough that an old inbox isn't a key
RESET_TOKEN_LIFETIME_MIN = 60
# 16 hex characters of the hash's sha256: enough to tell one password from the next
PASSWORD_FINGERPRINT_LENGTH = 16
# where the link lands: the booth (website/app/opium-den/live/booth), which reads ?reset=
RESET_PAGE_PATH = "/opium-den/live/booth"
RESET_QUERY_PARAM = "reset"


def can_reset(guest: DjGuest) -> bool:
    """
    Whether a dj can get a reset link: approved, on, with an email to send it to, and not
    Tyler's own profile (his password is the admin login's).

    Args:
        guest: The dj.

    Returns:
        bool: True if a link can go to them.
    """
    return bool(guest.email) and guest.is_active and guest.approved_at is not None and guest.user_id is None


def _password_fingerprint(guest: DjGuest) -> str:
    """
    A short fingerprint of the dj's current password hash (not the password itself).

    Args:
        guest: The dj.

    Returns:
        str: Hex characters that change whenever the password does.
    """
    return hashlib.sha256(guest.hashed_password.encode()).hexdigest()[:PASSWORD_FINGERPRINT_LENGTH]


def make_reset_token(guest: DjGuest) -> str:
    """
    A signed reset token for one dj, good until it expires or their password changes.

    Args:
        guest: The dj.

    Returns:
        str: The token.
    """
    payload = {
        "sub": str(guest.id),
        "scope": RESET_TOKEN_SCOPE,
        "pw": _password_fingerprint(guest),
        "exp": datetime.now(UTC) + timedelta(minutes=RESET_TOKEN_LIFETIME_MIN),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def reset_url(guest: DjGuest) -> str:
    """
    The link a reset email carries.

    Args:
        guest: The dj.

    Returns:
        str: Like "https://tyler-schwenk.com/opium-den/live/booth?reset=<token>".
    """
    return f"{settings.SITE_URL}{RESET_PAGE_PATH}?{RESET_QUERY_PARAM}={make_reset_token(guest)}"


def guest_for_reset_token(db: Session, token: str) -> DjGuest | None:
    """
    The dj a reset token's for, if it's still good: signed by us, a reset token, not
    expired, their password unchanged since, and them still able to reset.

    Args:
        db: Database session.
        token: The token from the link.

    Returns:
        DjGuest | None: The dj, or None for a bad, expired or spent token.
    """
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None
    subject = str(payload.get("sub", ""))
    if payload.get("scope") != RESET_TOKEN_SCOPE or not subject.isdigit():
        return None
    guest = db.get(DjGuest, int(subject))
    if guest is None or not can_reset(guest):
        return None
    if payload.get("pw") != _password_fingerprint(guest):
        return None
    return guest

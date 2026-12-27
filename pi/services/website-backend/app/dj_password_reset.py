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
from app.models import DenMember, DjGuest
from sqlalchemy.orm import Session

# what the token's scope says, so nothing mistakes it for a login
RESET_TOKEN_SCOPE = "dj-password-reset"
# long enough to find the email and click it, short enough that an old inbox isn't a key
RESET_TOKEN_LIFETIME_MIN = 60
# 16 hex characters of the hash's sha256: enough to tell one password from the next
PASSWORD_FINGERPRINT_LENGTH = 16
# the same for the app's accounts (app/models/den.py), whose link lands on a page of its own
MEMBER_RESET_TOKEN_SCOPE = "den-password-reset"
MEMBER_RESET_PAGE_PATH = "/reset"
# where the link lands: the booth (website/den/app/booth), which reads ?reset=
RESET_PAGE_PATH = "/booth"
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


def _password_fingerprint(account: DjGuest | DenMember) -> str:
    """
    A short fingerprint of an account's current password hash (not the password itself).

    Args:
        account: The dj or member.

    Returns:
        str: Hex characters that change whenever the password does.
    """
    return hashlib.sha256(account.hashed_password.encode()).hexdigest()[:PASSWORD_FINGERPRINT_LENGTH]


def make_reset_token(guest: DjGuest) -> str:
    """
    A signed reset token for one dj, good until it expires or their password changes.

    Args:
        guest: The dj.

    Returns:
        str: The token.
    """
    return _sign_reset(guest, RESET_TOKEN_SCOPE)


def _sign_reset(account: DjGuest | DenMember, scope: str) -> str:
    """
    A signed reset token for an account.

    Args:
        account: The dj or member.
        scope: Which of the two it is.

    Returns:
        str: The token.
    """
    payload = {
        "sub": str(account.id),
        "scope": scope,
        "pw": _password_fingerprint(account),
        "exp": datetime.now(UTC) + timedelta(minutes=RESET_TOKEN_LIFETIME_MIN),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def reset_url(guest: DjGuest) -> str:
    """
    The link a reset email carries.

    Args:
        guest: The dj.

    Returns:
        str: Like "https://opiumden.live/booth?reset=<token>".
    """
    return f"{settings.DEN_SITE_URL}{RESET_PAGE_PATH}?{RESET_QUERY_PARAM}={make_reset_token(guest)}"


def member_reset_url(member: DenMember) -> str:
    """
    The link a member's reset email carries.

    Args:
        member: The member.

    Returns:
        str: Like "https://opiumden.live/reset?reset=<token>".
    """
    token = _sign_reset(member, MEMBER_RESET_TOKEN_SCOPE)
    return f"{settings.DEN_SITE_URL}{MEMBER_RESET_PAGE_PATH}?{RESET_QUERY_PARAM}={token}"


def _account_id(token: str, scope: str) -> tuple[int, str] | None:
    """
    Reads a reset token.

    Args:
        token: The token from the link.
        scope: Which kind it has to be.

    Returns:
        tuple[int, str] | None: The account's id and its password's fingerprint when the
            link was made, or None for a bad or expired token.
    """
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None
    if payload.get("scope") != scope:
        return None
    return int(payload["sub"]), payload["pw"]


def member_for_reset_token(db: Session, token: str) -> DenMember | None:
    """
    The member a reset token's for, if it's still good (see guest_for_reset_token).

    Args:
        db: Database session.
        token: The token from the link.

    Returns:
        DenMember | None: The member, or None for a bad, expired or spent token.
    """
    found = _account_id(token, MEMBER_RESET_TOKEN_SCOPE)
    if found is None:
        return None
    member_id, fingerprint = found
    member = db.get(DenMember, member_id)
    if member is None or member.hashed_password is None or fingerprint != _password_fingerprint(member):
        return None
    return member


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
    found = _account_id(token, RESET_TOKEN_SCOPE)
    if found is None:
        return None
    guest_id, fingerprint = found
    guest = db.get(DjGuest, guest_id)
    if guest is None or not can_reset(guest) or fingerprint != _password_fingerprint(guest):
        return None
    return guest

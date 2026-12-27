"""
Den member accounts: finding one from what someone typed to log in, and keeping its
password the same as its dj account's.

There's one login for everything. A member who becomes a dj logs in to the site's booth
with their handle and the same password, and a dj who joined on the site gets a member the
first time they log in to the app. Accounts are only ever joined up by someone proving
they know the password: dj emails aren't checked, so matching on those alone would let
anyone take over a booth.
"""

import logging
import random

from app.kiln_firings import utc_now_naive
from app.models import DenMember, DjGuest, User
from app.routers.auth import hash_password, verify_password
from app.schemas import DJ_ROOM_CHARACTER_COUNT, MAX_DJ_CHAT_NICKNAME_LENGTH
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


def normalize_login(login: str) -> str:
    """what someone typed as their email or handle, the way they're stored."""
    return login.strip().removeprefix("@").lower()


def email_taken(db: Session, email: str) -> bool:
    """
    Says whether a member already logs in with an address.

    Args:
        db: Database session.
        email: The address, lowercase.

    Returns:
        bool: True if it's someone's.
    """
    return db.query(DenMember.id).filter(DenMember.email == email).first() is not None


def set_password(member: DenMember | None, dj: DjGuest | None, password: str) -> None:
    """
    Sets a new password on a member and their dj account together, and logs the member out
    everywhere. The caller commits.

    Args:
        member: The member, or None for a dj who hasn't got one.
        dj: Their dj account, or None.
        password: The new password.
    """
    hashed = hash_password(password)
    if dj is not None:
        dj.hashed_password = hashed
    if member is not None and not member.is_admin_member:
        member.hashed_password = hashed
        member.logins_since = utc_now_naive().replace(microsecond=0)


def knows_password(db: Session, member: DenMember, password: str) -> bool:
    """
    Checks a member's password: Tyler's is his admin login's.

    Args:
        db: Database session.
        member: The member.
        password: The password as typed.

    Returns:
        bool: True if it's right.
    """
    hashed = db.get(User, member.user_id).hashed_password if member.is_admin_member else member.hashed_password
    return verify_password(password, hashed)


def _new_member(db: Session, name: str, email: str | None, **fields) -> DenMember:
    """
    Makes the member for a login that didn't have one.

    Args:
        db: Database session.
        name: What to call them in the rooms, cut to fit.
        email: Their address, left off if another member has it.
        fields: hashed_password or user_id.

    Returns:
        DenMember: The member, added and committed.
    """
    now = utc_now_naive()
    email = email.lower() if email else None
    member = DenMember(
        email=None if email is None or email_taken(db, email) else email,
        name=name[:MAX_DJ_CHAT_NICKNAME_LENGTH].strip(),
        avatar=random.randrange(DJ_ROOM_CHARACTER_COUNT),
        logins_since=now.replace(microsecond=0),
        created_at=now,
        **fields,
    )
    db.add(member)
    return member


def _admin_member(db: Session, user: User) -> DenMember:
    """
    Tyler's member, made and joined to his dj profile the first time he logs in.

    Args:
        db: Database session.
        user: The admin account.

    Returns:
        DenMember: His member.
    """
    member = db.query(DenMember).filter(DenMember.user_id == user.id).first()
    if member is not None:
        return member
    dj = db.query(DjGuest).filter(DjGuest.user_id == user.id).first()
    member = _new_member(db, dj.name if dj is not None else "Tyler", user.email, user_id=user.id)
    if dj is not None:
        dj.member = member
    db.commit()
    return member


def _dj_member(db: Session, dj: DjGuest) -> DenMember:
    """
    A dj's member, made the first time they log in to the app.

    Args:
        db: Database session.
        dj: The dj, who's just proved they know the password.

    Returns:
        DenMember: Their member.
    """
    if dj.member is None:
        dj.member = _new_member(db, dj.name, dj.email, hashed_password=dj.hashed_password)
        db.commit()
        logger.info(f"den members: made a member for dj {dj.username}")
    return dj.member


def member_for_login(db: Session, login: str, password: str) -> DenMember | None:
    """
    Whoever a login and password belong to: a member by email, Tyler by his admin email,
    or a dj by handle or email.

    Args:
        db: Database session.
        login: The email or handle as typed.
        password: The password as typed.

    Returns:
        DenMember | None: The member, or None if nothing matches.
    """
    login = normalize_login(login)
    member = db.query(DenMember).filter(DenMember.email == login, DenMember.user_id.is_(None)).first()
    if member is not None and verify_password(password, member.hashed_password):
        return member
    admin = db.query(User).filter(func.lower(User.email) == login, User.is_active.is_(True)).first()
    if admin is not None and verify_password(password, admin.hashed_password):
        return _admin_member(db, admin)
    djs = db.query(DjGuest).filter(or_(DjGuest.username == login, func.lower(DjGuest.email) == login), DjGuest.user_id.is_(None))
    match = next((dj for dj in djs if verify_password(password, dj.hashed_password)), None)
    return _dj_member(db, match) if match is not None else None

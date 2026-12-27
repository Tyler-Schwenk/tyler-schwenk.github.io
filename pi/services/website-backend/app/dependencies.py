"""FastAPI dependencies for auth.

Five kinds of token, all JWTs signed with JWT_SECRET (see app/routers/auth.py):

- admin (tyler): no `scope` claim. Passes everything. On the dj endpoints it's also
  Tyler as a dj: his own dj profile is the one linked to the admin account.
- kiln editor (jude): `scope` is KILN_EDITOR_SCOPE. Only passes the kiln journal's
  write endpoints, and lets reads include private notes and photos.
- dj: `scope` is DJ_GUEST_SCOPE, `sub` is "dj-guest:<id>". Only passes their own
  profile, their own sets, and live alerts while they're on air. One whose account is
  still waiting on Tyler only passes their own profile (require_dj_profile).
- member: `scope` is MEMBER_SCOPE, `sub` is "member:<id>". The app's login. Passes their
  own account, and as a dj token would if they've a dj account. Tyler's is his own dj
  here, not the admin.
- music: `scope` is MUSIC_SCOPE, `sub` is "music:<id>". Only passes the music library. The
  admin's in there too, as his own member row.

Public endpoints that show more to some logins (is_admin, is_kiln_editor,
optional_dj_actor) treat a bad token as no token, so a stale login never breaks the public page.

Admin tokens are checked against the secret only. Kiln editor and guest dj tokens also
look their login up, so removing a kiln login (scripts/create_kiln_editor.py --remove) or
turning a guest off (the DJ admin page, or scripts/create_dj_guest.py --disable) works
straight away.
"""

from dataclasses import dataclass
from datetime import UTC, datetime

import jwt
from app.config import settings
from app.database import get_db
from app.models import DenMember, DjGuest, KilnEditor, MusicMember, User
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

# the scope claim on kiln editor tokens, and how their subject starts (the username
# follows). admin tokens have no scope at all
KILN_EDITOR_SCOPE = "kiln"
KILN_EDITOR_SUBJECT_PREFIX = "kiln-editor:"
# the scope claim on guest dj tokens, and how their subject starts (the guest's id follows)
DJ_GUEST_SCOPE = "dj"
DJ_GUEST_SUBJECT_PREFIX = "dj-guest:"
# the same for music library members (the member's id follows)
MUSIC_SCOPE = "music"
MUSIC_SUBJECT_PREFIX = "music:"
# and for den members, the app's logins
MEMBER_SCOPE = "member"
MEMBER_SUBJECT_PREFIX = "member:"
# the logins a dj can use: the site's booth and the app
DJ_SCOPES = (DJ_GUEST_SCOPE, MEMBER_SCOPE)

bearer_scheme = HTTPBearer()
# same, but a missing header isn't an error, for endpoints anyone can read
optional_bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str) -> HTTPException:
    """
    Builds the 401 every bad token gets.

    Args:
        detail: What was wrong and what to do about it.

    Returns:
        HTTPException: A 401 with the bearer challenge header.
    """
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def decode_token(token: str) -> dict:
    """
    Verifies a JWT and returns its claims.

    Args:
        token: The raw JWT.

    Returns:
        dict: The token's claims. Always has a `sub`.

    Raises:
        HTTPException: 401 if the token is invalid, expired, or has no subject.
    """
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError:
        raise _unauthorized("invalid or expired token -- log in again") from None
    if payload.get("sub") is None:
        raise _unauthorized("invalid token -- no subject claim, log in again")
    return payload


def kiln_editor_subject(username: str) -> str:
    """
    The `sub` claim for a kiln editor's token.

    Args:
        username: The editor's username, lowercase.

    Returns:
        str: Like "kiln-editor:jude".
    """
    return f"{KILN_EDITOR_SUBJECT_PREFIX}{username}"


def _kiln_editor_exists(db: Session, payload: dict) -> bool:
    """
    Says whether the kiln login a token belongs to is still there, so removing it with
    scripts/create_kiln_editor.py --remove turns its tokens off straight away.

    Args:
        db: Database session.
        payload: Verified token claims with the kiln scope.

    Returns:
        bool: True if the subject names a kiln editor that still exists.
    """
    subject = str(payload["sub"])
    username = subject.removeprefix(KILN_EDITOR_SUBJECT_PREFIX)
    if subject == username:
        return False
    return db.query(KilnEditor.id).filter(KilnEditor.username == username).first() is not None


def _can_edit_kiln(db: Session, payload: dict) -> bool:
    """
    Says whether a token's claims allow writing kiln notes and photos.

    Args:
        db: Database session, for looking the kiln login up.
        payload: Verified token claims.

    Returns:
        bool: True for admin tokens (no scope), and kiln editor tokens whose login still exists.
    """
    scope = payload.get("scope")
    if scope is None:
        return True
    return scope == KILN_EDITOR_SCOPE and _kiln_editor_exists(db, payload)


def require_admin(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> None:
    """
    Lets only the admin through. A scoped token, like the kiln editor's, is turned away.

    Args:
        credentials: HTTP Authorization header parsed by HTTPBearer.

    Raises:
        HTTPException: 401 if the token is invalid or expired, 403 if it's a scoped token.
    """
    payload = decode_token(credentials.credentials)
    if payload.get("scope") is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"this login is only for {payload['scope']} -- log in as the admin for this",
        )


def require_kiln_editor(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> None:
    """
    Lets the kiln editor or the admin through.

    Args:
        credentials: HTTP Authorization header parsed by HTTPBearer.
        db: Database session, for looking the kiln login up.

    Raises:
        HTTPException: 401 if the token is invalid or expired, or its kiln login's been
            removed, 403 if it's scoped to something other than the kiln.
    """
    payload = decode_token(credentials.credentials)
    scope = payload.get("scope")
    if scope is None:
        return
    if scope == KILN_EDITOR_SCOPE:
        if not _kiln_editor_exists(db, payload):
            raise _unauthorized("this kiln login's been removed -- ask Tyler if that's a mistake")
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="this login can't edit the kiln page -- log in with the kiln login",
    )


def is_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_bearer_scheme),
) -> bool:
    """
    Says whether a request to a public endpoint comes from the admin, so it can see
    private things (hidden galleries and videos).

    A bad or expired token just means the public view, same as is_kiln_editor.

    Args:
        credentials: The Authorization header, if one was sent.

    Returns:
        bool: True if a valid admin token (no scope) was sent.
    """
    if credentials is None:
        return False
    try:
        payload = decode_token(credentials.credentials)
    except HTTPException:
        return False
    return payload.get("scope") is None


def is_logged_in(db: Session, token: str | None) -> bool:
    """
    Says whether a token belongs to anyone who can log in to the site: the admin, a kiln
    editor or an approved dj. A bad, expired or turned off login counts as logged out.

    Args:
        db: Database session, for the kiln and dj lookups.
        token: The raw JWT, if one was sent.

    Returns:
        bool: True for a valid login.
    """
    if token is None:
        return False
    try:
        payload = decode_token(token)
        if payload.get("scope") == DJ_GUEST_SCOPE:
            _active_guest(db, payload)
            return True
    except HTTPException:
        return False
    return _can_edit_kiln(db, payload)


ADMIN_DISPLAY_NAME = "Tyler"


def login_name(db: Session, token: str | None) -> str | None:
    """
    Who a token belongs to, for labeling their page views in the analytics.

    Args:
        db: Database session, for the kiln and dj lookups.
        token: The raw JWT, if one was sent.

    Returns:
        str | None: "Tyler" for the admin, a kiln editor's username capitalized ("Jude"),
            a dj's name, or None for no token or a bad one.
    """
    if token is None:
        return None
    try:
        payload = decode_token(token)
        scope = payload.get("scope")
        if scope is None:
            return ADMIN_DISPLAY_NAME
        if scope == DJ_GUEST_SCOPE:
            return _dj_login(db, payload).name
    except HTTPException:
        return None
    if scope == KILN_EDITOR_SCOPE and _kiln_editor_exists(db, payload):
        return str(payload["sub"]).removeprefix(KILN_EDITOR_SUBJECT_PREFIX).capitalize()
    return None


def is_kiln_editor(
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_bearer_scheme),
    db: Session = Depends(get_db),
) -> bool:
    """
    Says whether a request to a public endpoint comes from the kiln editor or admin.

    A bad or expired token just means the public view rather than an error, so a stale
    login never breaks the page for its viewer.

    Args:
        credentials: The Authorization header, if one was sent.
        db: Database session, for looking the kiln login up.

    Returns:
        bool: True if a valid admin token, or a kiln editor token whose login still
            exists, was sent.
    """
    if credentials is None:
        return False
    try:
        payload = decode_token(credentials.credentials)
    except HTTPException:
        return False
    return _can_edit_kiln(db, payload)


@dataclass(frozen=True)
class DjActor:
    """
    Who's making a request to an endpoint the admin and djs share.

    Attributes:
        guest: Their dj profile. For the admin it's Tyler's own (linked to the admin
            account), or None while he hasn't got one.
        is_admin: True for the admin, who can touch every set and see every private one.
    """
    guest: DjGuest | None
    is_admin: bool = False


def dj_guest_subject(guest_id: int) -> str:
    """
    The `sub` claim for a dj's token.

    Args:
        guest_id: The dj's id.

    Returns:
        str: Like "dj-guest:3".
    """
    return f"{DJ_GUEST_SUBJECT_PREFIX}{guest_id}"


def _is_from_before(payload: dict, guest: DjGuest) -> bool:
    """
    Whether a token's older than the account it names. Turning a request down deletes its
    row and sqlite hands the id out again, so a turned down person's token could
    otherwise open the next person's account.

    Args:
        payload: Verified token claims.
        guest: The account with the id in the token.

    Returns:
        bool: True if it was made for an earlier account. A token with no iat is from
            before waiting accounts had logins, so it's an approved dj's, whose id is
            never reused.
    """
    issued_at = payload.get("iat")
    if issued_at is None:
        return False
    # created_at is naive UTC to the second, and so is iat
    return _naive_utc(issued_at) < guest.created_at.replace(microsecond=0)


def _naive_utc(timestamp_s: float) -> datetime:
    """a token's time claim, like the times in the database."""
    return datetime.fromtimestamp(timestamp_s, UTC).replace(tzinfo=None)


def _member(db: Session, payload: dict) -> DenMember:
    """
    Looks up the member a member token belongs to.

    Args:
        db: Database session.
        payload: Verified token claims with the member scope.

    Returns:
        DenMember: The member.

    Raises:
        HTTPException: 401 if they're gone, or their password's changed since.
    """
    member = db.get(DenMember, int(str(payload["sub"]).removeprefix(MEMBER_SUBJECT_PREFIX)))
    if member is None:
        raise _unauthorized("this account's gone -- make a new one, or log in to another")
    if _naive_utc(payload["iat"]) < member.logins_since:
        raise _unauthorized("your password's changed since you logged in -- log in again")
    return member


def _member_dj(db: Session, payload: dict) -> DjGuest:
    """
    The dj account of a logged-in member, waiting on Tyler or approved.

    Args:
        db: Database session.
        payload: Verified token claims with the member scope.

    Returns:
        DjGuest: Their dj account.

    Raises:
        HTTPException: 403 if they haven't got one or it's turned off (not 401, their
            login's still good), plus whatever _member raises.
    """
    guest = _member(db, payload).dj
    if guest is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="you haven't got a dj account yet -- set one up from your profile")
    if not guest.is_active and not guest.is_waiting:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="your dj account's been turned off -- ask Tyler if that's a mistake")
    return guest


def _dj_login(db: Session, payload: dict) -> DjGuest:
    """
    Looks up the dj a dj token belongs to, waiting on Tyler or approved, checking they
    haven't been turned off.

    Args:
        db: Database session.
        payload: Verified token claims with the dj or member scope.

    Returns:
        DjGuest: The dj.

    Raises:
        HTTPException: 401 if the subject's malformed, the dj's gone, or their login's
            off, plus whatever _member_dj raises.
    """
    if payload.get("scope") == MEMBER_SCOPE:
        return _member_dj(db, payload)
    subject = str(payload["sub"])
    guest_id = subject.removeprefix(DJ_GUEST_SUBJECT_PREFIX)
    if subject == guest_id or not guest_id.isdigit():
        raise _unauthorized("invalid dj token -- log in again")
    guest = db.get(DjGuest, int(guest_id))
    if guest is None or _is_from_before(payload, guest):
        raise _unauthorized("this dj login's gone -- log in again, or ask Tyler if that's a mistake")
    if not guest.is_active and not guest.is_waiting:
        raise _unauthorized("this dj login's been turned off -- ask Tyler if that's a mistake")
    return guest


def _active_guest(db: Session, payload: dict) -> DjGuest:
    """
    Looks up the dj a dj token belongs to, checking Tyler's approved them and their
    login's still on.

    Args:
        db: Database session.
        payload: Verified token claims with the dj scope.

    Returns:
        DjGuest: The dj.

    Raises:
        HTTPException: 403 while they're waiting on Tyler, plus whatever _dj_login raises.
    """
    guest = _dj_login(db, payload)
    if guest.is_waiting:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="your account's still waiting on Tyler -- you'll get an email when you're in",
        )
    return guest


def _admin_dj(db: Session, payload: dict) -> DjGuest | None:
    """
    The admin's own dj profile: the one linked to the admin account the token's for
    (its `sub` is the account's email).

    Args:
        db: Database session.
        payload: Verified admin token claims (no scope).

    Returns:
        DjGuest | None: Tyler's dj profile, or None while it hasn't been made.
    """
    return db.query(DjGuest).join(User, User.id == DjGuest.user_id).filter(User.email == payload["sub"]).first()


def _dj_actor(db: Session, payload: dict) -> DjActor:
    """
    Who a verified admin or dj token is, as a DjActor.

    Args:
        db: Database session.
        payload: Verified token claims.

    Returns:
        DjActor: The admin (with their dj profile, if any) or the dj.

    Raises:
        HTTPException: 403 if it's scoped to something else (the kiln), 401 if a dj's
            login is off or gone.
    """
    scope = payload.get("scope")
    if scope is None:
        return DjActor(guest=_admin_dj(db, payload), is_admin=True)
    if scope not in DJ_SCOPES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"this login is only for {scope} -- log in as a dj or the admin for this",
        )
    return DjActor(guest=_active_guest(db, payload))


def require_dj_or_admin(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> DjActor:
    """
    Lets the admin or an active dj through, and says which. Endpoints that take this
    check what a dj's allowed to touch themselves (their own sets, say).

    Args:
        credentials: HTTP Authorization header parsed by HTTPBearer.
        db: Database session, for the dj lookup.

    Returns:
        DjActor: The dj, or the admin with their own dj profile.

    Raises:
        HTTPException: 401 if the token is invalid, expired or its dj is off, 403 if
            it's scoped to something else (the kiln).
    """
    return _dj_actor(db, decode_token(credentials.credentials))


def optional_dj_actor(
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_bearer_scheme),
    db: Session = Depends(get_db),
) -> DjActor | None:
    """
    Says whether a request to a public dj endpoint comes from the admin or a dj, so it
    can show them private sets too (the admin all of them, a dj their own).

    A bad or expired token, a turned off dj, or another login (the kiln) just means the
    public view, like is_admin.

    Args:
        credentials: The Authorization header, if one was sent.
        db: Database session, for the dj lookup.

    Returns:
        DjActor | None: The admin or the dj, or None for the public.
    """
    if credentials is None:
        return None
    try:
        return _dj_actor(db, decode_token(credentials.credentials))
    except HTTPException:
        return None


def require_dj_guest(actor: DjActor = Depends(require_dj_or_admin)) -> DjGuest:
    """
    Lets through anyone with a dj profile, for their own profile: a dj, or the admin once
    their own profile's been made.

    Args:
        actor: Who's asking.

    Returns:
        DjGuest: Their dj profile.

    Raises:
        HTTPException: 403 for the admin without a dj profile yet, plus whatever
            require_dj_or_admin raises.
    """
    if actor.guest is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="the admin login hasn't got a dj profile yet -- make it with scripts/create_dj_guest.py --admin",
        )
    return actor.guest


def require_dj_profile(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> DjGuest:
    """
    Like require_dj_guest, but a dj who's still waiting on Tyler gets through too. Only for
    endpoints about their own profile that give away nothing an unapproved stranger
    shouldn't have.

    Args:
        credentials: HTTP Authorization header parsed by HTTPBearer.
        db: Database session, for the dj lookup.

    Returns:
        DjGuest: Their dj profile.

    Raises:
        HTTPException: 401 if the token is invalid, expired or its dj is off, 403 if it's
            scoped to something else or the admin has no dj profile yet.
    """
    payload = decode_token(credentials.credentials)
    if payload.get("scope") in DJ_SCOPES:
        return _dj_login(db, payload)
    return require_dj_guest(_dj_actor(db, payload))


def require_member(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> DenMember:
    """Lets a logged-in den member through, and says which."""
    payload = decode_token(credentials.credentials)
    if payload.get("scope") != MEMBER_SCOPE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="this needs a den account -- log in to the app for this")
    return _member(db, payload)


def optional_member(
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_bearer_scheme),
    db: Session = Depends(get_db),
) -> DenMember | None:
    """The logged-in member, or None for nobody or a login that's no good any more."""
    if credentials is None:
        return None
    try:
        return require_member(credentials, db)
    except HTTPException:
        return None


def admin_music_member(db: Session, email: str) -> MusicMember:
    """the admin's own library member, made the first time he's here."""
    admin = db.query(User).filter(User.email == email).first()
    if admin is None:
        raise _unauthorized("this admin account's gone -- log in again")
    member = db.query(MusicMember).filter(MusicMember.user_id == admin.id).first()
    if member is None:
        member = MusicMember(username=ADMIN_DISPLAY_NAME.lower(), name=ADMIN_DISPLAY_NAME, user_id=admin.id)
        db.add(member)
        db.commit()
    return member


def require_music_member(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> MusicMember:
    """Lets the admin or an active library member through, and says which."""
    payload = decode_token(credentials.credentials)
    subject, scope = str(payload["sub"]), payload.get("scope")
    if scope is None:
        return admin_music_member(db, subject)
    if scope != MUSIC_SCOPE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"this login is only for {scope} -- log in to the library for this",
        )
    member = db.get(MusicMember, int(subject.removeprefix(MUSIC_SUBJECT_PREFIX)))
    if member is None or not member.is_active:
        raise _unauthorized("this library login's been turned off -- ask Tyler if that's a mistake")
    return member

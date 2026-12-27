"""
DJs router -- making an account, logging in, their own profile and photo, their public page,
Tyler approving them, and icecast checking their stream password. Everyone who plays in
the den is a dj here, Tyler too: his profile is linked to the admin account, his admin
login opens his booth, and he streams to /live (see app/models/dj.py, DjGuest).

How someone becomes a dj (pi/docs/services/dj-stream.md, "DJs"):

1. they make an account on the site (POST /signup): a name, a handle, their email and a
   password. It's a dj_guests row that's off and not approved, and Tyler gets an email
   about it. They're logged in to their booth, but only to their own profile and setup.
2. Tyler approves it from the DJ admin page (POST /{id}/approve). That turns them on,
   makes their stream password, opens up the shared tailscale invite, and emails them.
3. their booth's setup checklist shows what butt needs: their mount (their handle) and
   stream password. When butt connects, icecast asks POST /stream-auth whether the
   password's right for that mount, and the first time it is ticks the checklist.

Who can do what:

- anyone: make an account, ask for a password reset link (and use one), see guest djs'
  public pages and photos
- icecast: check a stream password (it holds nothing secret: the passwords are random
  and long, so asking it is no better than guessing)
- a dj who's waiting on Tyler (JWT with the "dj" scope, from POST /signup or /login):
  their own profile, links, photo, password and setup ticks
- an approved dj (the same JWT): that, plus their stream password
- the admin: their own dj profile like any dj (not a stream password: /live has
  icecast's own), plus everyone else's requests and logins, approving, turning off,
  resetting passwords
"""

import hmac
import logging
import secrets
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path

from app.config import settings
from app.database import get_db
from app.den_members import set_password
from app.den_push import BOOTH_LINK, member_pushes, send_pushes
from app.dependencies import (
    DJ_GUEST_SCOPE,
    dj_guest_subject,
    require_admin,
    require_dj_guest,
    require_dj_profile,
)
from app.dj_guest_email import approved_notice, request_notice, reset_notice, send_quietly
from app.dj_password_reset import can_reset, guest_for_reset_token
from app.image_utils import delete_photo_files, store_photo
from app.models import DenMember, DjGuest, DjGuestPhoto, DjSet, DjSetCoDj, DjSetGuest
from app.models.dj import dj_photo_access_key
from app.rate_limit import LOGIN_RATE_LIMIT, limiter
from app.routers.auth import create_access_token, hash_password, verify_password
from app.schemas import (
    DjGuestAdminRead,
    DjGuestAdminUpdate,
    DjGuestMe,
    DjGuestPasswordChange,
    DjGuestPasswordReset,
    DjGuestProfile,
    DjGuestPublic,
    DjGuestResetConfirm,
    DjGuestResetRequest,
    DjGuestSetupUpdate,
    DjGuestSignup,
    DjGuestUpdate,
    DjSetRead,
)
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dj/guests", tags=["DJ"])

# a phone photo is a few MB. room for big ones without letting one fill the ssd
MAX_GUEST_PHOTO_BYTES = 40 * 1024 * 1024
BYTES_PER_MB = 1024 * 1024
# guest photos sit next to the recordings, on the same ssd and mount
GUEST_PHOTOS_SUBDIR = "guest-photos"
# the site asks for a photo by its id (?v=), and a new upload gets a new id, so a given
# url never changes and can be cached for good
GUEST_PHOTO_CACHE_CONTROL = "public, max-age=31536000, immutable"

# making an account: a few tries an hour per visitor is plenty for typos, and a cap on how
# many can wait at once stops a script filling the table
SIGNUP_RATE_LIMIT = "5/hour"
# reset emails: a few tries an hour per visitor, so nobody can fill a dj's inbox
RESET_REQUEST_RATE_LIMIT = "5/hour"
MAX_WAITING_REQUESTS = 20
# 16 bytes is 32 hex characters: hex because butt and icecast's config both take it
# without escaping, long enough that guessing it through /stream-auth is hopeless
STREAM_PASSWORD_BYTES = 16
# a reset login password: 9 bytes is 12 url-safe characters, easy to send in a message
RESET_PASSWORD_BYTES = 9
# what icecast's url auth looks for in the answer to let a source in (auth_header in
# pi/services/dj-stream/icecast.xml.template)
ICECAST_AUTH_HEADER = "icecast-auth-user"
ICECAST_AUTH_ACCEPT = "1"
APPROVED_PUSH_TITLE = "You're in"
APPROVED_PUSH_BODY = "You're approved to dj in the den. Your booth has what you need to stream."


def guest_photos_dir() -> Path:
    """
    Where guest djs' photos are kept, a folder per guest.

    Returns:
        Path: DJ_SETS_DIR/guest-photos.
    """
    return Path(settings.DJ_SETS_DIR) / GUEST_PHOTOS_SUBDIR


def delete_guest_photo_files(photo: DjGuestPhoto | None) -> None:
    """
    Removes a guest's photo files from disk. The caller deletes (or replaces) the row.

    Args:
        photo: The photo, or None when they haven't got one (then this does nothing).
    """
    if photo is not None:
        delete_photo_files(guest_photos_dir(), photo.file_path, photo.thumbnail_path)


def new_stream_password() -> str:
    """
    Makes a random stream password for a guest's butt.

    Returns:
        str: 32 hex characters.
    """
    return secrets.token_hex(STREAM_PASSWORD_BYTES)


def utc_now() -> datetime:
    """
    Now, as naive UTC, like the dj tables' other times.

    Returns:
        datetime: The current time without a timezone.
    """
    return datetime.now(UTC).replace(tzinfo=None)


def check_handle_free(db: Session, handle: str) -> None:
    """
    Makes sure nobody has a handle (as a login or a mount) and it isn't Tyler's mount.

    Args:
        db: Database session.
        handle: The handle, already lowercased and checked.

    Raises:
        HTTPException: 409 if it's taken or Tyler's.
    """
    if f"/{handle}" == settings.DJ_STREAM_MOUNT:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"{handle!r} is Tyler's -- pick another handle")
    holder = db.query(DjGuest.id).filter(or_(DjGuest.username == handle, DjGuest.mount == handle)).first()
    if holder is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"{handle!r} is taken -- pick another handle")


def get_guest_or_404(db: Session, guest_id: int) -> DjGuest:
    """
    Looks a guest dj (or request) up by id.

    Args:
        db: Database session.
        guest_id: Their id.

    Returns:
        DjGuest: The guest.

    Raises:
        HTTPException: 404 if there's no such guest.
    """
    guest = db.get(DjGuest, guest_id)
    if guest is None:
        raise HTTPException(status_code=404, detail=f"no guest dj {guest_id} -- reload the list")
    return guest


def guest_public_sets(db: Session, guest_id: int) -> list[DjSet]:
    """
    Every finished public set a guest dj played, on their own stream or added to someone
    else's, newest first.

    Args:
        db: Database session.
        guest_id: The guest's id.

    Returns:
        list[DjSet]: Their public sets.
    """
    return (
        db.query(DjSet)
        .filter(
            or_(DjSet.guest_link.has(DjSetGuest.guest_id == guest_id), DjSet.co_dj_links.any(DjSetCoDj.guest_id == guest_id)),
            DjSet.ended_at.is_not(None),
            DjSet.is_private.is_(False),
        )
        .order_by(DjSet.started_at.desc())
        .all()
    )


def login_token(guest: DjGuest) -> dict:
    """
    A fresh login for a dj.

    Args:
        guest: The dj.

    Returns:
        dict: access_token and token_type, like POST /auth/login.
    """
    token = create_access_token(dj_guest_subject(guest.id), scope=DJ_GUEST_SCOPE)
    return {"access_token": token, "token_type": "bearer"}


def note_first_connect(db: Session, guest: DjGuest) -> None:
    """
    Remembers the first time icecast let a dj's butt in, for their setup checklist. A
    failure's only logged: it's not worth refusing their stream over.

    Args:
        db: Database session.
        guest: The dj.

    Side effects:
        Sets first_connected_at, if it isn't already.
    """
    if guest.first_connected_at is not None:
        return
    guest.first_connected_at = utc_now()
    try:
        db.commit()
    except SQLAlchemyError as err:
        db.rollback()
        logger.error(f"dj guests: couldn't note a dj's first connect ({err}) -- their setup ticks on a later one")


@router.post("/signup", status_code=status.HTTP_201_CREATED)
@limiter.limit(SIGNUP_RATE_LIMIT)
def sign_up(
    request: Request,
    signup: DjGuestSignup,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> dict:
    """
    Makes a guest dj account and logs them in. Until Tyler approves it, it only opens
    their own profile and setup (require_dj_profile).

    Args:
        request: Incoming request, used by the rate limiter.
        signup: Their name, handle, email, password and a note for Tyler.
        background_tasks: Where the email to Tyler is queued.
        db: Database session.

    Returns:
        dict: access_token and token_type, like POST /login.

    Raises:
        HTTPException: 409 if the handle's taken, 429 if too many requests are already waiting.

    Side effects:
        Adds a dj_guests row, and emails DJ_GUEST_REQUEST_EMAIL about it when that's set.
    """
    guest = add_request(
        db,
        name=signup.name,
        handle=signup.handle,
        email=str(signup.email),
        note=signup.note,
        hashed_password=hash_password(signup.password),
    )
    background_tasks.add_task(send_quietly, request_notice(guest))
    return login_token(guest)


def add_request(
    db: Session, *, name: str, handle: str, email: str | None, note: str | None, hashed_password: str, member: DenMember | None = None
) -> DjGuest:
    """
    Adds a dj account waiting on Tyler, for a sign-up on the site or a member in the app.

    Args:
        db: Database session.
        name: What the site calls them.
        handle: Their login, mount and page's address.
        email: How to reach them.
        note: What they said to Tyler.
        hashed_password: Their password's hash.
        member: The member asking, None from the site.

    Returns:
        DjGuest: The account, saved.

    Raises:
        HTTPException: 409 if the handle's taken, 429 if too many requests are already waiting.
    """
    waiting = db.query(DjGuest).filter(DjGuest.approved_at.is_(None)).count()
    if waiting >= MAX_WAITING_REQUESTS:
        logger.warning(f"dj guests: turned a request away, {waiting} already waiting")
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="there are a lot of requests waiting already -- try again in a few days, or message Tyler",
        )
    check_handle_free(db, handle)
    guest = DjGuest(
        username=handle,
        mount=handle,
        hashed_password=hashed_password,
        name=name,
        email=email,
        signup_note=note,
        is_active=False,
        member=member,
    )
    db.add(guest)
    try:
        db.commit()
    except IntegrityError as err:
        # someone took the handle between the check and the insert
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=f"{handle!r} is taken -- pick another handle"
        ) from err
    logger.info(f"dj guests: {guest.username} asked to join")
    return guest


@router.post("/login")
@limiter.limit(LOGIN_RATE_LIMIT)
def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
) -> dict:
    """
    Logs a guest dj in. The token only works for their own profile, sets and live alerts,
    and only their profile while they're waiting on Tyler.

    Args:
        request: Incoming request, used by the rate limiter.
        form_data: OAuth2 password form, with username and password.
        db: Database session.

    Returns:
        dict: access_token and token_type, like POST /auth/login.

    Raises:
        HTTPException: 401 if the username or password is wrong, 403 if the login's
            turned off.
    """
    guest = db.query(DjGuest).filter(DjGuest.username == form_data.username.strip().lower()).first()
    # deliberately vague, so it doesn't say which usernames exist
    if guest is None or not verify_password(form_data.password, guest.hashed_password):
        logger.warning("dj guests: failed login")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="wrong handle or password -- check both, or ask Tyler to reset it",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not guest.is_active and not guest.is_waiting:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="this dj login's been turned off -- ask Tyler if that's a mistake",
        )
    logger.info(f"dj guests: {guest.username} logged in")
    return login_token(guest)


@router.post("/password-reset", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(RESET_REQUEST_RATE_LIMIT)
def request_password_reset(
    request: Request,
    reset: DjGuestResetRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> None:
    """
    Emails a reset link to a dj who forgot their password, found by their handle or their
    email. It answers the same whether or not anyone matched, so it can't be used to find
    out who's a dj. Only approved djs who are on and have an email get one (not Tyler's
    own profile: his password's the admin login's). See app/dj_password_reset.py.

    Args:
        request: Incoming request, used by the rate limiter.
        reset: Their handle (with or without an @) or their email.
        background_tasks: Where the email is queued.
        db: Database session.

    Side effects:
        Emails a reset link to each matching dj, when mail's set up.
    """
    login = reset.login.strip().removeprefix("@").lower()
    guests = db.query(DjGuest).filter(or_(DjGuest.username == login, func.lower(DjGuest.email) == login)).all()
    resettable = [guest for guest in guests if can_reset(guest)]
    if not resettable:
        logger.info("dj guests: a reset was asked for, nobody matched who can reset")
        return
    for guest in resettable:
        logger.info(f"dj guests: sending {guest.username} a password reset link")
        background_tasks.add_task(send_quietly, reset_notice(guest))


@router.post("/password-reset/confirm")
@limiter.limit(LOGIN_RATE_LIMIT)
def confirm_password_reset(request: Request, confirm: DjGuestResetConfirm, db: Session = Depends(get_db)) -> dict:
    """
    Sets a new password from a reset link, and logs them straight in. Changing the
    password spends the link.

    Args:
        request: Incoming request, used by the rate limiter.
        confirm: The link's token and the new password.
        db: Database session.

    Returns:
        dict: access_token and token_type, like POST /login.

    Raises:
        HTTPException: 400 if the link's bad, expired or already used. 422 if the new
            password's too short.
    """
    guest = guest_for_reset_token(db, confirm.token)
    if guest is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="this reset link's expired or already been used -- ask for a new one from the booth's log in",
        )
    set_password(guest.member, guest, confirm.new_password)
    db.commit()
    logger.info(f"dj guests: {guest.username} set a new password from a reset link")
    return login_token(guest)


@router.post("/stream-auth")
def stream_auth(
    mount: str = Form(""),
    password: str = Form("", alias="pass"),
    db: Session = Depends(get_db),
) -> Response:
    """
    Icecast asking whether a source can stream to a guest's mount (url auth's stream_auth,
    see pi/services/dj-stream/icecast.xml.template). Tyler's /live never comes here: it
    has its own password in icecast's config.

    Args:
        mount: The mount butt's connecting to, like "/tracepoint".
        password: The password butt sent.
        db: Database session.

    Returns:
        Response: 200 either way. Carries icecast-auth-user: 1 when the password's right
            for an active guest's mount, which is what lets icecast take the stream.

    Side effects:
        Remembers the first time it's right, for their booth's setup checklist.
    """
    handle = mount.strip().lstrip("/")
    guest = db.query(DjGuest).filter(DjGuest.mount == handle, DjGuest.is_active.is_(True)).first()
    expected = guest.stream_password if guest is not None else None
    # bytes, since compare_digest won't take a str with non-ascii characters in it
    if expected and hmac.compare_digest(password.encode(), expected.encode()):
        logger.info(f"dj guests: let {guest.username} stream to {mount}")
        note_first_connect(db, guest)
        return Response(headers={ICECAST_AUTH_HEADER: ICECAST_AUTH_ACCEPT})
    logger.warning(f"dj guests: turned away a stream to {mount!r} (unknown mount, login off, or wrong password)")
    return Response()


@router.get("/profiles", response_model=list[DjGuestPublic])
def list_profiles(db: Session = Depends(get_db)) -> list[DjGuest]:
    """
    Every guest dj who's approved and on, by name, for the live section's list of them.

    Args:
        db: Database session.

    Returns:
        list[DjGuest]: The guests.
    """
    return (
        db.query(DjGuest)
        .filter(DjGuest.approved_at.is_not(None), DjGuest.is_active.is_(True))
        .order_by(DjGuest.name)
        .all()
    )


@router.get("/profiles/{handle}", response_model=DjGuestProfile)
def get_profile(handle: str, db: Session = Depends(get_db)) -> DjGuestProfile:
    """
    A guest dj's public page: name, photo, bio, links and every set they've played
    (their own or added to), except private ones. Still there after they're turned off, since
    their sets are.

    Args:
        handle: Their handle, like "tracepoint".
        db: Database session.

    Returns:
        DjGuestProfile: Their page.

    Raises:
        HTTPException: 404 if there's no approved guest with that handle.
    """
    guest = db.query(DjGuest).filter(DjGuest.mount == handle.strip().lower(), DjGuest.approved_at.is_not(None)).first()
    if guest is None:
        raise HTTPException(status_code=404, detail=f"no guest dj called {handle!r} -- check the link")
    public = DjGuestPublic.model_validate(guest)
    sets = [DjSetRead.model_validate(dj_set) for dj_set in guest_public_sets(db, guest.id)]
    return DjGuestProfile(**public.model_dump(), links=guest.links or [], sets=sets)


@router.get("/me", response_model=DjGuestMe)
def get_me(guest: DjGuest = Depends(require_dj_profile)) -> DjGuest:
    """
    The logged-in guest dj's profile, with their setup so far and, once Tyler's approved
    them, their stream password for butt and the tailscale invite.

    Args:
        guest: The guest, from their token.

    Returns:
        DjGuest: Their profile.
    """
    return guest


@router.patch("/me", response_model=DjGuestMe)
def update_me(
    update: DjGuestUpdate,
    guest: DjGuest = Depends(require_dj_profile),
    db: Session = Depends(get_db),
) -> DjGuest:
    """
    Edits the logged-in guest dj's name, bio, email and links. Only the fields sent
    change; a null name is ignored (it can't be cleared), a blank or null bio, a null
    email or an empty links list clears it.

    Args:
        update: The fields to change.
        guest: The guest, from their token.
        db: Database session.

    Returns:
        DjGuest: The updated profile.
    """
    sent = update.model_fields_set
    if "name" in sent and update.name is not None:
        guest.name = update.name
    if "bio" in sent:
        guest.bio = update.bio or None
    if "email" in sent:
        guest.email = str(update.email) if update.email else None
    if "links" in sent:
        guest.links = [link.model_dump() for link in update.links or []] or None
    db.commit()
    db.refresh(guest)
    return guest


@router.put("/me/setup", response_model=DjGuestMe)
def update_my_setup(
    update: DjGuestSetupUpdate,
    guest: DjGuest = Depends(require_dj_profile),
    db: Session = Depends(get_db),
) -> DjGuest:
    """
    Ticks one of the logged-in guest dj's by-hand setup steps on or off. Does nothing if
    it's that way already.

    Args:
        update: The step, and whether it's done.
        guest: The guest, from their token.
        db: Database session.

    Returns:
        DjGuest: Their profile, with the steps they've ticked.
    """
    others = [step for step in guest.setup_done or [] if step != update.step]
    guest.setup_done = [*others, update.step] if update.done else others
    db.commit()
    db.refresh(guest)
    return guest


@router.put("/me/password", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(LOGIN_RATE_LIMIT)
def change_my_password(
    request: Request,
    change: DjGuestPasswordChange,
    guest: DjGuest = Depends(require_dj_profile),
    db: Session = Depends(get_db),
) -> None:
    """
    Changes the logged-in guest dj's password. Their current one's asked for too, so a
    phone left logged in can't be used to lock them out. Rate limited like the login,
    since it's a password check too.

    Args:
        request: Incoming request, used by the rate limiter.
        change: The current password and the new one (at least 8 characters).
        guest: The guest, from their token.
        db: Database session.

    Raises:
        HTTPException: 403 if the current password's wrong, 422 if the new one's too short.
    """
    if not verify_password(change.current_password, guest.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="your current password's wrong -- forgot it? ask Tyler to reset it",
        )
    set_password(guest.member, guest, change.new_password)
    db.commit()
    logger.info(f"dj guests: {guest.username} changed their password")


@router.post("/me/stream-password", response_model=DjGuestMe)
def renew_my_stream_password(guest: DjGuest = Depends(require_dj_guest), db: Session = Depends(get_db)) -> DjGuest:
    """
    Gives the logged-in dj a new stream password, for when the old one got out. butt
    needs the new one before it can connect again; a stream already going carries on.

    Args:
        guest: The dj, from their token.
        db: Database session.

    Returns:
        DjGuest: Their profile, with the new stream password.

    Raises:
        HTTPException: 409 for Tyler's own profile, which streams to /live with
            icecast's own password (pi/services/dj-stream/.env) instead.
    """
    if guest.is_admin_dj:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="you stream to /live with icecast's own password -- change it in pi/services/dj-stream/.env",
        )
    guest.stream_password = new_stream_password()
    db.commit()
    db.refresh(guest)
    logger.info(f"dj guests: {guest.username} got a new stream password")
    return guest


@router.put("/me/photo", response_model=DjGuestMe)
def upload_my_photo(
    file: UploadFile = File(...),
    guest: DjGuest = Depends(require_dj_profile),
    db: Session = Depends(get_db),
) -> DjGuest:
    """
    Sets the logged-in guest dj's photo, replacing any they had. HEIC and sideways phone
    photos get converted like gallery uploads.

    Args:
        file: The image.
        guest: The guest, from their token.
        db: Database session.

    Returns:
        DjGuest: Their profile, with the new photo's id.

    Raises:
        HTTPException: 413 if the file's too big, 400 if it isn't an image.

    Side effects:
        Saves the image and a thumbnail under DJ_SETS_DIR/guest-photos, and deletes the old ones.
    """
    content = file.file.read(MAX_GUEST_PHOTO_BYTES + 1)
    if len(content) > MAX_GUEST_PHOTO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"{file.filename} is over {MAX_GUEST_PHOTO_BYTES // BYTES_PER_MB} MB -- shrink it or pick a smaller one",
        )
    stored = store_photo(guest_photos_dir(), f"guest_{guest.id}", content, file.filename or "photo")
    fields = asdict(stored)
    # the photo row has no column for it
    fields.pop("file_size")

    if guest.photo is not None:
        delete_guest_photo_files(guest.photo)
        guest.photo = None
        # the old row has to be gone before the new one goes in, guest_id is unique
        db.flush()
    guest.photo = DjGuestPhoto(**fields)
    db.commit()
    db.refresh(guest)
    logger.info(f"dj guests: {guest.username} has a new photo ({guest.photo_id})")
    return guest


@router.delete("/me/photo", response_model=DjGuestMe)
def delete_my_photo(guest: DjGuest = Depends(require_dj_profile), db: Session = Depends(get_db)) -> DjGuest:
    """
    Takes the logged-in guest dj's photo off. Does nothing if they haven't got one.

    Args:
        guest: The guest, from their token.
        db: Database session.

    Returns:
        DjGuest: Their profile, without a photo.

    Side effects:
        Deletes the image and its thumbnail from disk.
    """
    if guest.photo is not None:
        delete_guest_photo_files(guest.photo)
        guest.photo = None
        db.commit()
        db.refresh(guest)
        logger.info(f"dj guests: {guest.username} removed their photo")
    return guest


@router.get("", response_model=list[DjGuestAdminRead], dependencies=[Depends(require_admin)])
def list_guests(db: Session = Depends(get_db)) -> list[DjGuest]:
    """
    Everyone for the DJ admin page: waiting requests first (oldest first), then the
    approved djs by name. Tyler's own profile isn't in it: it's his admin login, not one
    to approve or turn off.

    Args:
        db: Database session.

    Returns:
        list[DjGuest]: The guests and requests.
    """
    others = db.query(DjGuest).filter(DjGuest.user_id.is_(None))
    waiting = others.filter(DjGuest.approved_at.is_(None)).order_by(DjGuest.created_at).all()
    approved = others.filter(DjGuest.approved_at.is_not(None)).order_by(DjGuest.name).all()
    return waiting + approved


@router.post("/{guest_id}/approve", response_model=DjGuestAdminRead, dependencies=[Depends(require_admin)])
def approve_guest(
    guest_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> DjGuest:
    """
    Approves a request: turns them on, makes their stream password, and emails them
    (with the shared tailscale invite, DJ_GUEST_TAILSCALE_INVITE_URL, when it's set).

    Args:
        guest_id: The request's id.
        background_tasks: Where the email to them is queued.
        db: Database session.

    Returns:
        DjGuest: The guest, approved.

    Raises:
        HTTPException: 404 if there's no such request, 409 if it's already approved.

    Side effects:
        Emails the guest (when they gave an address and mail's set up).
    """
    guest = get_guest_or_404(db, guest_id)
    if guest.approved_at is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"{guest.name} is already approved -- reload the list")
    guest.approved_at = utc_now()
    guest.is_active = True
    guest.stream_password = guest.stream_password or new_stream_password()
    db.commit()
    db.refresh(guest)
    logger.info(f"dj guests: approved {guest.username}")
    background_tasks.add_task(send_quietly, approved_notice(guest))
    if guest.member is not None:
        background_tasks.add_task(send_pushes, member_pushes(db, guest.member, APPROVED_PUSH_TITLE, APPROVED_PUSH_BODY, BOOTH_LINK))
    return guest


@router.patch("/{guest_id}", response_model=DjGuestAdminRead, dependencies=[Depends(require_admin)])
def update_guest(guest_id: int, update: DjGuestAdminUpdate, db: Session = Depends(get_db)) -> DjGuest:
    """
    Turns an approved guest's login on or off. Off takes
    effect straight away: their tokens stop working and icecast won't take their stream
    (one already going carries on until it stops). Their sets stay up.

    Args:
        guest_id: The guest's id.
        update: What to change.
        db: Database session.

    Returns:
        DjGuest: The guest.

    Raises:
        HTTPException: 404 if there's no such guest, 409 if it's a waiting request being
            turned on (approve it instead).
    """
    guest = get_guest_or_404(db, guest_id)
    if update.is_active and guest.approved_at is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="that request's still waiting -- approve it instead")
    guest.is_active = update.is_active
    db.commit()
    db.refresh(guest)
    logger.info(f"dj guests: admin updated {guest.username} (on: {guest.is_active})")
    return guest


@router.delete("/{guest_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def turn_down_request(guest_id: int, db: Session = Depends(get_db)) -> None:
    """
    Turns a waiting request down, deleting it so the handle's free again. Approved guests
    can't be deleted (their sets point at them); turn them off instead.

    Args:
        guest_id: The request's id.
        db: Database session.

    Raises:
        HTTPException: 404 if there's no such request, 409 if it's an approved guest.
    """
    guest = get_guest_or_404(db, guest_id)
    if guest.approved_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{guest.name} is an approved guest with sets -- turn them off instead",
        )
    delete_guest_photo_files(guest.photo)
    db.delete(guest)
    db.commit()
    logger.info(f"dj guests: turned down {guest.username}'s request")


@router.post("/{guest_id}/password", response_model=DjGuestPasswordReset, dependencies=[Depends(require_admin)])
def reset_guest_password(guest_id: int, db: Session = Depends(get_db)) -> DjGuestPasswordReset:
    """
    Gives a guest who forgot their login password a new random one, for Tyler to send
    them. They can change it from their booth after.

    Args:
        guest_id: The guest's id.
        db: Database session.

    Returns:
        DjGuestPasswordReset: The new password. It isn't kept anywhere but its hash.

    Raises:
        HTTPException: 404 if there's no such guest.
    """
    guest = get_guest_or_404(db, guest_id)
    password = secrets.token_urlsafe(RESET_PASSWORD_BYTES)
    set_password(guest.member, guest, password)
    db.commit()
    logger.info(f"dj guests: admin reset {guest.username}'s password")
    return DjGuestPasswordReset(password=password)


def can_see_photo(guest: DjGuest, photo: DjGuestPhoto, key: str | None) -> bool:
    """
    Whether a request can have a guest's photo: anyone once they're approved, only whoever
    has its key while they're waiting.

    Args:
        guest: Whose photo it is.
        photo: The photo.
        key: The key from the url, if any.

    Returns:
        bool: True if it can be served.
    """
    if not guest.is_waiting:
        return True
    # bytes, since compare_digest won't take a str with non-ascii characters in it
    return hmac.compare_digest((key or "").encode(), dj_photo_access_key(photo.id).encode())


@router.get("/{guest_id}/photo")
def get_guest_photo(
    guest_id: int, thumbnail: bool = False, key: str | None = None, db: Session = Depends(get_db)
) -> FileResponse:
    """
    A guest dj's photo, or its thumbnail. The site adds ?v=<photo id> so each upload gets
    its own url, which is why it can be cached for good. A waiting dj's isn't public, so it
    needs the key only their booth gets.

    Args:
        guest_id: The guest's id.
        thumbnail: Serve the thumbnail (about 400 px) instead, if there is one.
        key: Their photo_key, while they're waiting on Tyler.
        db: Database session.

    Returns:
        FileResponse: The image.

    Raises:
        HTTPException: 404 if there's no such guest, they have no photo, they're waiting
            and the key's wrong, or the file's missing.
    """
    guest = db.get(DjGuest, guest_id)
    if guest is None or guest.photo is None or not can_see_photo(guest, guest.photo, key):
        raise HTTPException(status_code=404, detail=f"guest dj {guest_id} has no photo")
    photo = guest.photo
    relative_path = photo.thumbnail_path if thumbnail and photo.thumbnail_path else photo.file_path
    path = guest_photos_dir() / relative_path
    if not path.exists():
        logger.error(f"dj guests: guest {guest_id}'s photo is missing at {path}")
        raise HTTPException(
            status_code=404,
            detail=f"guest dj {guest_id}'s photo is missing on the pi -- upload it again from the guest dj booth",
        )
    return FileResponse(path, media_type=photo.mime_type, headers={"Cache-Control": GUEST_PHOTO_CACHE_CONTROL})

"""
Den members router -- accounts for the app: making one, logging in, their name, dancer and
picture, asking to dj, and deleting it all. See app/den_members.py for how these and dj
accounts fit together.

Nothing here is needed to listen. A member's login (JWT with the "member" scope) also
works on the dj endpoints once they've a dj account (app/dependencies.py).
"""

import logging

from app.database import get_db
from app.den_members import (
    email_taken,
    knows_password,
    member_for_login,
    normalize_login,
    set_password,
)
from app.dependencies import MEMBER_SCOPE, MEMBER_SUBJECT_PREFIX, require_member
from app.dj_guest_email import member_reset_notice, request_notice, reset_notice, send_quietly
from app.dj_password_reset import can_reset, member_for_reset_token
from app.dj_stream import watcher
from app.kiln_firings import utc_now_naive
from app.models import (
    DenMember,
    DenPushDevice,
    DenPushFollow,
    DjAlertFollow,
    DjBan,
    DjChatMessage,
    DjChatName,
    DjGuest,
    DjReport,
    DjRoomPhoto,
    DjRoomVisit,
    DjRoomVisitPhoto,
    DjSet,
    DjSetCoDj,
    DjSetGuest,
)
from app.moderation import check_not_banned
from app.rate_limit import LOGIN_RATE_LIMIT, limiter
from app.routers.auth import create_access_token, hash_password
from app.routers.dj import remove_set
from app.routers.dj_guests import add_request, delete_guest_photo_files
from app.routers.dj_room import remove_room_photo, save_room_photo
from app.schemas import (
    DenBecomeDj,
    DenDeleteConfirm,
    DenEmailChange,
    DenLogin,
    DenMemberMe,
    DenMemberSignup,
    DenMemberUpdate,
    DenResetConfirm,
    DjGuestPasswordChange,
    DjGuestResetRequest,
)
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    Request,
    UploadFile,
    status,
)
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/den", tags=["Den"])

# per visitor IP. enough for a few people on one network, not for making accounts by script
SIGNUP_RATE_LIMIT = "5/minute;10/hour"
# reset emails, so nobody can fill someone's inbox
RESET_REQUEST_RATE_LIMIT = "5/hour"
# per visitor IP, for changing pictures
PHOTO_RATE_LIMIT = "6/minute;30/hour"
WRONG_PASSWORD_DETAIL = "that password's wrong -- forgot it? log out and use the reset link on the login page"
EMAIL_TAKEN_DETAIL = "there's already an account with that email -- log in instead, or reset its password"


def _login(member: DenMember) -> DenLogin:
    """
    A fresh login for a member.

    Args:
        member: The member.

    Returns:
        DenLogin: Their token and account.
    """
    token = create_access_token(f"{MEMBER_SUBJECT_PREFIX}{member.id}", scope=MEMBER_SCOPE)
    return DenLogin(access_token=token, member=DenMemberMe.model_validate(member))


def _check_password(db: Session, member: DenMember, password: str) -> None:
    """
    Makes sure it's really them, for changes a phone left lying around shouldn't make.

    Args:
        db: Database session.
        member: The member.
        password: The password as typed.

    Raises:
        HTTPException: 403 if it's wrong.
    """
    if not knows_password(db, member, password):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=WRONG_PASSWORD_DETAIL)


def _check_not_admin(member: DenMember) -> None:
    """
    Keeps Tyler's own account out of the app's hands: it's the site's admin login.

    Args:
        member: The member.

    Raises:
        HTTPException: 409 if it's Tyler's.
    """
    if member.is_admin_member:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="this is the site's admin login -- it can't be changed or deleted from here")


def _save(db: Session, member: DenMember) -> DenMember:
    """commits a change to a member and reads it back."""
    db.commit()
    db.refresh(member)
    return member


@router.post("/signup", response_model=DenLogin, status_code=status.HTTP_201_CREATED)
@limiter.limit(SIGNUP_RATE_LIMIT)
def sign_up(request: Request, signup: DenMemberSignup, db: Session = Depends(get_db)) -> DenLogin:
    """
    Makes a member account and logs it in.

    Args:
        request: Incoming request, used by the rate limiter.
        signup: Their email, password, name and dancer.
        db: Database session.

    Returns:
        DenLogin: Their token and account.

    Raises:
        HTTPException: 409 if the email already has an account, as a member or a dj, 429
            past the rate limit.
    """
    email = signup.email.lower()
    is_dj = db.query(DjGuest.id).filter(func.lower(DjGuest.email) == email).first() is not None
    if is_dj or email_taken(db, email):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_TAKEN_DETAIL)
    now = utc_now_naive()
    member = DenMember(
        email=email,
        hashed_password=hash_password(signup.password),
        name=signup.name,
        avatar=signup.avatar,
        logins_since=now.replace(microsecond=0),
        created_at=now,
    )
    db.add(member)
    try:
        db.commit()
    except IntegrityError as err:
        # someone took it between the check and the insert
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_TAKEN_DETAIL) from err
    logger.info(f"den members: {member.id} signed up")
    return _login(member)


@router.post("/login", response_model=DenLogin)
@limiter.limit(LOGIN_RATE_LIMIT)
def login(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)) -> DenLogin:
    """
    Logs in with an email, a dj handle, or Tyler's admin login. A dj who's never used the
    app gets their member here.

    Args:
        request: Incoming request, used by the rate limiter.
        form_data: OAuth2 password form, with username (the email or handle) and password.
        db: Database session.

    Returns:
        DenLogin: Their token and account.

    Raises:
        HTTPException: 401 if nothing matches, 429 past the rate limit.
    """
    member = member_for_login(db, form_data.username, form_data.password)
    if member is None:
        logger.warning("den members: failed login")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="wrong email, handle or password -- check them, or reset your password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _login(member)


@router.post("/refresh", response_model=DenLogin)
def refresh(member: DenMember = Depends(require_member)) -> DenLogin:
    """
    Swaps a login that still works for a fresh one, so using the app keeps it logged in.

    Args:
        member: The member, from their token.

    Returns:
        DenLogin: A new token, and their account as it is now.
    """
    return _login(member)


@router.post("/password-reset", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(RESET_REQUEST_RATE_LIMIT)
def request_password_reset(
    request: Request,
    reset: DjGuestResetRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> None:
    """
    Emails a reset link to whoever an email or dj handle belongs to. Answers the same
    whether or not anyone matched. A dj who's never used the app gets the booth's link.

    Args:
        request: Incoming request, used by the rate limiter.
        reset: Their email or handle.
        background_tasks: Where the email is queued.
        db: Database session.
    """
    login_name = normalize_login(reset.login)
    members = (
        db.query(DenMember)
        .filter(
            or_(DenMember.email == login_name, DenMember.dj.has(DjGuest.username == login_name)),
            DenMember.email.is_not(None),
            DenMember.user_id.is_(None),
        )
        .all()
    )
    for member in members:
        background_tasks.add_task(send_quietly, member_reset_notice(member))
    if members:
        return
    djs = db.query(DjGuest).filter(or_(DjGuest.username == login_name, func.lower(DjGuest.email) == login_name)).all()
    for dj in djs:
        if can_reset(dj):
            background_tasks.add_task(send_quietly, reset_notice(dj))


@router.post("/password-reset/confirm", response_model=DenLogin)
@limiter.limit(LOGIN_RATE_LIMIT)
def confirm_password_reset(request: Request, confirm: DenResetConfirm, db: Session = Depends(get_db)) -> DenLogin:
    """
    Sets a new password from a reset link, which spends it.

    Args:
        request: Incoming request, used by the rate limiter.
        confirm: The link's token and the new password.
        db: Database session.

    Returns:
        DenLogin: A fresh login. Every other one stops working.

    Raises:
        HTTPException: 400 if the link's bad, expired or already used.
    """
    member = member_for_reset_token(db, confirm.token)
    if member is None:
        raise HTTPException(status_code=400, detail="this reset link's expired or already been used -- ask for a new one from the app's login page")
    set_password(member, member.dj, confirm.new_password)
    db.commit()
    logger.info(f"den members: {member.id} set a new password from a reset link")
    return _login(member)


@router.get("/me", response_model=DenMemberMe)
def get_me(member: DenMember = Depends(require_member)) -> DenMember:
    """The logged-in member's account, with their dj account if they've one."""
    return member


@router.patch("/me", response_model=DenMemberMe)
def update_me(update: DenMemberUpdate, member: DenMember = Depends(require_member), db: Session = Depends(get_db)) -> DenMember:
    """
    Changes the logged-in member's name or dancer. Picking a dancer keeps their picture;
    deleting that is what goes back to dancing.

    Args:
        update: The fields to change.
        member: The member, from their token.
        db: Database session.

    Returns:
        DenMember: The updated account.
    """
    if update.name is not None:
        member.name = update.name
    if update.avatar is not None:
        member.avatar = update.avatar
    return _save(db, member)


@router.put("/me/photo", response_model=DenMemberMe)
@limiter.limit(PHOTO_RATE_LIMIT)
def upload_my_photo(
    request: Request,
    file: UploadFile = File(...),
    member: DenMember = Depends(require_member),
    db: Session = Depends(get_db),
) -> DenMember:
    """
    Sets the picture the logged-in member stands in the rooms as. The one before stays
    in the replays it was in.

    Args:
        request: Incoming request, used by the rate limiter.
        file: The image.
        member: The member, from their token.
        db: Database session.

    Returns:
        DenMember: Their account, with the new picture.

    Raises:
        HTTPException: 413 if it's too big, 400 if it isn't an image, 403 if they're banned.
    """
    check_not_banned(db, member.owner_key_hash)
    member.photo_id = save_room_photo(db, file, member.owner_key_hash).id
    return _save(db, member)


@router.delete("/me/photo", response_model=DenMemberMe)
def remove_my_photo(member: DenMember = Depends(require_member), db: Session = Depends(get_db)) -> DenMember:
    """Goes back to the logged-in member's dancer, deleting their picture everywhere."""
    if member.photo_id is not None:
        remove_room_photo(db, db.get(DjRoomPhoto, member.photo_id))
    return _save(db, member)


@router.put("/me/email", response_model=DenMemberMe)
@limiter.limit(LOGIN_RATE_LIMIT)
def change_my_email(
    request: Request, change: DenEmailChange, member: DenMember = Depends(require_member), db: Session = Depends(get_db)
) -> DenMember:
    """
    Changes the logged-in member's email, and their dj account's with it.

    Args:
        request: Incoming request, used by the rate limiter.
        change: The new email, and their password.
        member: The member, from their token.
        db: Database session.

    Returns:
        DenMember: The updated account.

    Raises:
        HTTPException: 403 if the password's wrong, 409 if the email's someone else's or
            it's Tyler's account.
    """
    _check_not_admin(member)
    _check_password(db, member, change.current_password)
    email = change.email.lower()
    if email != member.email and email_taken(db, email):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="another account already has that email -- use a different one")
    member.email = email
    if member.dj is not None:
        member.dj.email = email
    return _save(db, member)


@router.put("/me/password", response_model=DenLogin)
@limiter.limit(LOGIN_RATE_LIMIT)
def change_my_password(
    request: Request, change: DjGuestPasswordChange, member: DenMember = Depends(require_member), db: Session = Depends(get_db)
) -> DenLogin:
    """
    Changes the logged-in member's password, and their dj account's with it. Logs them out
    everywhere else.

    Args:
        request: Incoming request, used by the rate limiter.
        change: Their current password and the new one.
        member: The member, from their token.
        db: Database session.

    Returns:
        DenLogin: A fresh login for this phone.

    Raises:
        HTTPException: 403 if the current password's wrong, 409 for Tyler's account.
    """
    _check_not_admin(member)
    _check_password(db, member, change.current_password)
    set_password(member, member.dj, change.new_password)
    db.commit()
    return _login(member)


@router.post("/me/dj", response_model=DenMemberMe, status_code=status.HTTP_201_CREATED)
@limiter.limit(SIGNUP_RATE_LIMIT)
def become_dj(
    request: Request,
    asked: DenBecomeDj,
    background_tasks: BackgroundTasks,
    member: DenMember = Depends(require_member),
    db: Session = Depends(get_db),
) -> DenMember:
    """
    Asks to dj, like signing up on the site, but with the login they have. Their booth opens
    straight away with the setup they can do while Tyler decides.

    Args:
        request: Incoming request, used by the rate limiter.
        asked: Their dj name, handle and a note for Tyler.
        background_tasks: Where the email to Tyler is queued.
        member: The member, from their token.
        db: Database session.

    Returns:
        DenMember: Their account, with its dj account waiting.

    Raises:
        HTTPException: 409 if they're a dj already, the handle's taken or it's Tyler's
            account, 429 if too many are waiting.
    """
    _check_not_admin(member)
    if member.dj is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="you've already got a dj account -- it's in your booth")
    guest = add_request(
        db,
        name=asked.name,
        handle=asked.handle,
        email=member.email,
        note=asked.note,
        hashed_password=member.hashed_password,
        member=member,
    )
    background_tasks.add_task(send_quietly, request_notice(guest))
    return _save(db, member)


def _delete_dj(db: Session, dj: DjGuest) -> None:
    """
    Deletes a dj account: their profile, photo and follows, and the sets they played on
    their own stream, recordings and all. Sets they only joined stay, without them. The
    caller commits.

    Args:
        db: Database session.
        dj: The dj.

    Raises:
        HTTPException: 409 while they're on air.
    """
    if any(stream.guest_id == dj.id for stream in watcher.streams.values()):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="you're on air -- stop streaming first, then delete it")
    for dj_set in db.query(DjSet).filter(DjSet.guest_link.has(DjSetGuest.guest_id == dj.id)):
        remove_set(db, dj_set)
    for table in (DjSetCoDj, DjAlertFollow, DenPushFollow):
        db.query(table).filter(table.guest_id == dj.id).delete()
    delete_guest_photo_files(dj.photo)
    db.delete(dj)
    logger.info(f"den members: deleted dj {dj.username}")


def _delete_room_traces(db: Session, key_hash: str) -> None:
    """
    Deletes everything someone left in the live rooms: their messages, their name, their
    visits and their pictures. The caller commits.

    Args:
        db: Database session.
        key_hash: Their hashed owner key.
    """
    for photo in db.query(DjRoomPhoto).filter(DjRoomPhoto.owner_key_hash == key_hash):
        remove_room_photo(db, photo)
    visit_ids = db.query(DjRoomVisit.id).filter(DjRoomVisit.author_key_hash == key_hash)
    db.query(DjRoomVisitPhoto).filter(DjRoomVisitPhoto.visit_id.in_(visit_ids)).delete()
    db.query(DjRoomVisit).filter(DjRoomVisit.author_key_hash == key_hash).delete()
    db.query(DjChatMessage).filter(DjChatMessage.author_key_hash == key_hash).delete()
    db.query(DjReport).filter(DjReport.author_key_hash == key_hash).delete()
    for table in (DjChatName, DjBan):
        db.query(table).filter(table.owner_key_hash == key_hash).delete()
    for stream in watcher.streams.values():
        stream.people.kick(key_hash)


@router.post("/me/dj/delete", response_model=DenMemberMe)
@limiter.limit(LOGIN_RATE_LIMIT)
def delete_my_dj(
    request: Request, confirm: DenDeleteConfirm, member: DenMember = Depends(require_member), db: Session = Depends(get_db)
) -> DenMember:
    """
    Deletes the logged-in member's dj account and its sets for good (_delete_dj), keeping
    the rest of their account.

    Args:
        request: Incoming request, used by the rate limiter.
        confirm: Their password.
        member: The member, from their token.
        db: Database session.

    Returns:
        DenMember: Their account, without the dj one.

    Raises:
        HTTPException: 403 if the password's wrong, 404 without a dj account, 409 while
            on air or for Tyler's account.
    """
    _check_not_admin(member)
    _check_password(db, member, confirm.current_password)
    if member.dj is None:
        raise HTTPException(status_code=404, detail="you haven't got a dj account, so there's nothing to delete")
    _delete_dj(db, member.dj)
    return _save(db, member)


@router.post("/me/delete", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(LOGIN_RATE_LIMIT)
def delete_me(
    request: Request, confirm: DenDeleteConfirm, member: DenMember = Depends(require_member), db: Session = Depends(get_db)
) -> None:
    """
    Deletes the logged-in member's account for good, with their dj account, messages and
    pictures. Their phones stay signed up for alerts, no longer tied to anyone.

    Args:
        request: Incoming request, used by the rate limiter.
        confirm: Their password.
        member: The member, from their token.
        db: Database session.

    Raises:
        HTTPException: 403 if the password's wrong, 409 while on air or for Tyler's account.
    """
    _check_not_admin(member)
    _check_password(db, member, confirm.current_password)
    if member.dj is not None:
        _delete_dj(db, member.dj)
    _delete_room_traces(db, member.owner_key_hash)
    db.query(DenPushDevice).filter(DenPushDevice.member_id == member.id).update({DenPushDevice.member_id: None})
    db.delete(member)
    db.commit()
    logger.info("den members: deleted an account")

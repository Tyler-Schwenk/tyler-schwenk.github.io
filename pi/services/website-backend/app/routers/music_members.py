"""
Music library logins: logging in, your own password, and the admin adding people.

Only Tyler and the few people he adds get in. He uses the admin login.
"""

import logging

from app.database import get_db
from app.dependencies import (
    MUSIC_SCOPE,
    MUSIC_SUBJECT_PREFIX,
    require_admin,
    require_music_member,
)
from app.models import MusicMember
from app.music_keys import media_key
from app.rate_limit import LOGIN_RATE_LIMIT, limiter
from app.routers.auth import create_access_token, hash_password, verify_password
from app.schemas.music import (
    MAX_MUSIC_PASSWORD_BYTES,
    MusicMe,
    MusicMemberCreate,
    MusicMemberRead,
    MusicMemberUpdate,
    MusicPasswordChange,
)
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/music", tags=["Music"])


def _password_matches(member: MusicMember | None, password: str) -> bool:
    # the admin's member row has no password. bcrypt throws on one that's too long
    if member is None or member.hashed_password is None or len(password.encode()) > MAX_MUSIC_PASSWORD_BYTES:
        return False
    return verify_password(password, member.hashed_password)


@router.post("/login")
@limiter.limit(LOGIN_RATE_LIMIT)
def login(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)) -> dict:
    """Swaps a library member's username and password for a 30-day token. The admin logs in at /auth/login."""
    member = db.query(MusicMember).filter(MusicMember.username == form_data.username.strip().lower()).first()
    if not _password_matches(member, form_data.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="wrong username or password -- check both, or ask Tyler to reset it")
    if not member.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="this login's been turned off -- ask Tyler if that's a mistake")
    token = create_access_token(f"{MUSIC_SUBJECT_PREFIX}{member.id}", MUSIC_SCOPE)
    return {"access_token": token, "token_type": "bearer"}


@router.get("/me", response_model=MusicMe)
def read_me(member: MusicMember = Depends(require_music_member)) -> MusicMe:
    """Who's logged in, and the key for their audio and art urls."""
    return MusicMe(**MusicMemberRead.model_validate(member).model_dump(), media_key=media_key(member.id))


@router.put("/me/password", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(LOGIN_RATE_LIMIT)
def change_my_password(
    request: Request,
    change: MusicPasswordChange,
    member: MusicMember = Depends(require_music_member),
    db: Session = Depends(get_db),
) -> None:
    if not _password_matches(member, change.current_password):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="your current password's wrong -- forgot it? ask Tyler to reset it")
    member.hashed_password = hash_password(change.new_password)
    db.commit()


@router.get("/members", response_model=list[MusicMemberRead], dependencies=[Depends(require_admin)])
def list_members(db: Session = Depends(get_db)) -> list[MusicMember]:
    return db.query(MusicMember).order_by(MusicMember.id).all()


@router.post("/members", response_model=MusicMemberRead, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_admin)])
def add_member(new: MusicMemberCreate, db: Session = Depends(get_db)) -> MusicMember:
    if db.query(MusicMember.id).filter(MusicMember.username == new.username).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"{new.username!r} is taken -- pick another username")
    member = MusicMember(name=new.name, username=new.username, hashed_password=hash_password(new.password))
    db.add(member)
    db.commit()
    logger.info("music: added member %s", member.username)
    return member


@router.patch("/members/{member_id}", response_model=MusicMemberRead, dependencies=[Depends(require_admin)])
def update_member(member_id: int, update: MusicMemberUpdate, db: Session = Depends(get_db)) -> MusicMember:
    """Turns a login on or off, or sets its password. Off works straight away, audio links included."""
    member = db.get(MusicMember, member_id)
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="no such member -- reload the page")
    if member.is_admin:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="that's the admin's own login -- change it with scripts/create_admin.py")
    if update.is_active is not None:
        member.is_active = update.is_active
    if update.password is not None:
        member.hashed_password = hash_password(update.password)
    db.commit()
    return member

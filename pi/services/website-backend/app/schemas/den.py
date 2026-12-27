"""Den schemas: member accounts, push devices, reports and bans."""

from datetime import datetime
from typing import Literal

from app.schemas.dj import (
    DJ_ROOM_CHARACTER_COUNT,
    MAX_DJ_CHAT_NICKNAME_LENGTH,
    MAX_DJ_GUEST_NAME_LENGTH,
    MAX_DJ_ROOM_NAME_LENGTH,
    _one_line,
)
from app.schemas.dj_alerts import MAX_EMAIL_LENGTH
from app.schemas.dj_guests import (
    MAX_DJ_GUEST_HANDLE_LENGTH,
    MAX_DJ_GUEST_PASSWORD_LENGTH,
    MAX_DJ_GUEST_SIGNUP_NOTE_LENGTH,
    MAX_RESET_TOKEN_LENGTH,
    MIN_DJ_GUEST_HANDLE_LENGTH,
    MIN_DJ_GUEST_PASSWORD_LENGTH,
    DjGuestMe,
    check_handle,
)
from app.word_filter import has_blocked_word
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

MAX_REPORT_NOTE_LENGTH = 500
# an author id is 16 hex characters (app/moderation.py)
MAX_AUTHOR_ID_LENGTH = 32
MAX_PUSH_TOKEN_LENGTH = 200
# what an expo push token looks like. anything else can't be sent to
PUSH_TOKEN_PATTERN = r"^Expo(nent)?PushToken\[[^\[\]]+\]$"
# far more djs than there are, it just bounds the request
MAX_PUSH_FOLLOWS = 200

DenReportReason = Literal["harassment", "hate", "sexual", "spam", "other"]


def check_member_name(value: str) -> str:
    """
    Checks a name someone will go by in the rooms.

    Args:
        value: The name, already on one line.

    Returns:
        str: The same name.

    Raises:
        ValueError: If it's blank or has a blocked word in it.
    """
    if not value:
        raise ValueError("can't be empty -- pick a name first")
    if has_blocked_word(value):
        raise ValueError("that name's not ok here -- pick another one")
    return value


class DenMemberSignup(BaseModel):
    """Making a member account."""
    email: EmailStr = Field(..., max_length=MAX_EMAIL_LENGTH)
    password: str = Field(..., min_length=MIN_DJ_GUEST_PASSWORD_LENGTH, max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)
    name: str = Field(..., max_length=MAX_DJ_CHAT_NICKNAME_LENGTH)
    avatar: int = Field(..., ge=0, lt=DJ_ROOM_CHARACTER_COUNT)

    @field_validator("name", mode="before")
    @classmethod
    def name_on_one_line(cls, value: object) -> object:
        """trims and flattens the name; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def name_is_ok(cls, value: str) -> str:
        """rejects a blank or blocked name."""
        return check_member_name(value)


class DenMemberMe(BaseModel):
    """
    A member's own account. owner_key is the secret their phone uses in the live rooms, so
    they're one person on every device.
    """
    id: int
    email: str | None = None
    name: str
    avatar: int
    photo_id: int | None = Field(None, description="the picture they stand in the room as (/dj/room/photos/{id}), null for their dancer")
    owner_key: str
    is_admin_member: bool = Field(False, description="tyler's own: password, email and deleting aren't changed here")
    dj: DjGuestMe | None = Field(None, description="their dj account, null without one")

    model_config = ConfigDict(from_attributes=True)


class DenLogin(BaseModel):
    """A fresh login, and the account it opened."""
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    member: DenMemberMe


class DenMemberUpdate(BaseModel):
    """A member changing their name or dancer. Only the fields sent change."""
    name: str | None = Field(None, max_length=MAX_DJ_CHAT_NICKNAME_LENGTH)
    avatar: int | None = Field(None, ge=0, lt=DJ_ROOM_CHARACTER_COUNT)

    @field_validator("name", mode="before")
    @classmethod
    def name_on_one_line(cls, value: object) -> object:
        """trims and flattens the name; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def name_is_ok(cls, value: str | None) -> str | None:
        """rejects a blank or blocked name (leave it out to keep the old one)."""
        return check_member_name(value) if value is not None else None


class DenEmailChange(BaseModel):
    """A member changing their email, which is their login, so it takes their password."""
    email: EmailStr = Field(..., max_length=MAX_EMAIL_LENGTH)
    current_password: str = Field(..., max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)


class DenDeleteConfirm(BaseModel):
    """Deleting an account, or just its dj side. There's no undo, so it takes their password."""
    current_password: str = Field(..., max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)


class DenResetConfirm(BaseModel):
    """Setting a new password from a reset link."""
    token: str = Field(..., min_length=1, max_length=MAX_RESET_TOKEN_LENGTH)
    new_password: str = Field(..., min_length=MIN_DJ_GUEST_PASSWORD_LENGTH, max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)


class DenBecomeDj(BaseModel):
    """A member asking to be a dj. Their login stays the one they have."""
    name: str = Field(..., max_length=MAX_DJ_GUEST_NAME_LENGTH)
    handle: str = Field(..., min_length=MIN_DJ_GUEST_HANDLE_LENGTH, max_length=MAX_DJ_GUEST_HANDLE_LENGTH)
    note: str | None = Field(None, max_length=MAX_DJ_GUEST_SIGNUP_NOTE_LENGTH)

    @field_validator("name", mode="before")
    @classmethod
    def name_on_one_line(cls, value: object) -> object:
        """trims and flattens the name; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def name_is_ok(cls, value: str) -> str:
        """rejects a blank or blocked name."""
        return check_member_name(value)

    @field_validator("handle")
    @classmethod
    def handle_is_safe(cls, value: str) -> str:
        """lowercases the handle and checks its characters."""
        return check_handle(value)

    @field_validator("note", mode="before")
    @classmethod
    def trim_note(cls, value: object) -> object:
        """trims the note; blank becomes none."""
        return (value.strip() or None) if isinstance(value, str) else value


class DenPushToken(BaseModel):
    """A phone, by its Expo push token."""
    token: str = Field(..., max_length=MAX_PUSH_TOKEN_LENGTH, pattern=PUSH_TOKEN_PATTERN)


class DenPushSettings(DenPushToken):
    """What a phone wants alerts for: every dj, or only the ones in dj_ids. Neither still hears about its own dj account."""
    all_djs: bool
    dj_ids: list[int] = Field(default_factory=list, max_length=MAX_PUSH_FOLLOWS)


class DjReportCreate(BaseModel):
    """
    Reporting a chat message (message_id), or a person in a live room (author_id and room).
    """
    message_id: int | None = None
    author_id: str | None = Field(None, max_length=MAX_AUTHOR_ID_LENGTH)
    room: str | None = Field(None, max_length=MAX_DJ_ROOM_NAME_LENGTH)
    reason: DenReportReason
    note: str | None = Field(None, max_length=MAX_REPORT_NOTE_LENGTH)

    @field_validator("note", mode="before")
    @classmethod
    def trim_note(cls, value: object) -> object:
        """trims the note; blank becomes none."""
        return (value.strip() or None) if isinstance(value, str) else value


class DjReportRead(BaseModel):
    """A report as the DJ admin page lists it."""
    id: int
    message_id: int | None = Field(None, description="null for a person, or once the message is deleted")
    nickname: str
    content: str | None = None
    photo_id: int | None = Field(None, description="null without one, or once it's removed")
    room: str | None = None
    reason: DenReportReason
    note: str | None = None
    created_at: datetime
    can_ban: bool = Field(..., description="false for messages from before who sent them was kept")
    is_banned: bool


class DjBanRead(BaseModel):
    """Someone banned from the rooms and chat, as the DJ admin page lists them."""
    id: int
    nickname: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

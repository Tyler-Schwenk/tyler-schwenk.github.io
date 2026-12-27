"""Den models: member accounts, phones that get push alerts, and moderation (reports and bans)."""

import hashlib

from app.database import Base
from app.models.dj import ROOM_COLUMN_LENGTH, access_key
from app.schemas import (
    MAX_DJ_CHAT_MESSAGE_LENGTH,
    MAX_DJ_CHAT_NICKNAME_LENGTH,
    MAX_EMAIL_LENGTH,
    MAX_PUSH_TOKEN_LENGTH,
    MAX_REPORT_NOTE_LENGTH,
)
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

MEMBER_OWNER_KEY_PREFIX = "den-member-owner:"


class DenMember(Base):
    """
    DenMember model: someone's den account, for the app. Optional: listening never needs
    one. A dj is a member with a dj_guests row (dj), and the two share a password
    (app/den_members.py set_password).

    Attributes:
        email: Their login, lowercase. Null for a dj who came in with their handle and
            whose address someone else already has
        hashed_password: Null for Tyler's, whose password is the admin login's
        user_id: The admin account this is the member of (Tyler's), null for everyone else
        avatar: Their dancer, 0 up, like DjRoomVisit.avatar
        photo_id: The picture they stand in the room as instead, a dj_room_photos row
        logins_since: Logins from before this are off. Moves up when the password changes
    """
    __tablename__ = "den_members"
    # owner_key comes from the id, so an id must never come back
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    email = Column(String(MAX_EMAIL_LENGTH), unique=True, nullable=True)
    hashed_password = Column(String(255), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=True)
    name = Column(String(MAX_DJ_CHAT_NICKNAME_LENGTH), nullable=False)
    avatar = Column(Integer, nullable=False)
    photo_id = Column(Integer, ForeignKey("dj_room_photos.id"), nullable=True)
    logins_since = Column(DateTime, nullable=False)
    created_at = Column(DateTime, nullable=False)

    dj = relationship("DjGuest", uselist=False, back_populates="member")

    @property
    def is_admin_member(self) -> bool:
        """whether it's tyler's own, which logs in with the admin password and can't be deleted."""
        return self.user_id is not None

    @property
    def owner_key(self) -> str:
        """
        the key their phones use in the live rooms, instead of each making up its own. it's
        what makes them the same person, with the same name and picture, on every device.
        """
        return access_key(f"{MEMBER_OWNER_KEY_PREFIX}{self.id}")

    @property
    def owner_key_hash(self) -> str:
        """what the rooms and chat know them by (app/dj_room.py hash_key)."""
        return hashlib.sha256(self.owner_key.encode()).hexdigest()


class DenPushDevice(Base):
    """
    DenPushDevice model: a phone that wants a push when a dj sends a live alert. No
    account needed. Like DjAlertSubscriber, it's on for every dj or only the ones in follows.

    Attributes:
        token: Its Expo push token, which is all it takes to send to it
        member_id: Who's logged in on it, null for nobody. For telling a dj they're approved
    """
    __tablename__ = "den_push_devices"

    id = Column(Integer, primary_key=True)
    token = Column(String(MAX_PUSH_TOKEN_LENGTH), unique=True, nullable=False)
    all_djs = Column(Boolean, nullable=False)
    member_id = Column(Integer, ForeignKey("den_members.id"), nullable=True, index=True)
    created_at = Column(DateTime, nullable=False)

    follows = relationship("DenPushFollow", cascade="all, delete-orphan")


class DenPushFollow(Base):
    """DenPushFollow model: a phone following one dj, when it isn't on for all of them."""
    __tablename__ = "den_push_follows"

    device_id = Column(Integer, ForeignKey("den_push_devices.id"), primary_key=True)
    guest_id = Column(Integer, ForeignKey("dj_guests.id"), primary_key=True, index=True)


class DjReport(Base):
    """
    DjReport model: someone reporting a chat message or a person in a live room. Keeps its
    own copy of what was reported, so it still says something after the message is gone.

    Attributes:
        message_id: The message, null for a report about a person
        photo_id: The picture they were standing in the room as, null without one
        author_key_hash: Who it's about, for banning them. Null for messages from before
            that was kept
    """
    __tablename__ = "dj_reports"

    id = Column(Integer, primary_key=True)
    message_id = Column(Integer, nullable=True)
    nickname = Column(String(MAX_DJ_CHAT_NICKNAME_LENGTH), nullable=False)
    content = Column(String(MAX_DJ_CHAT_MESSAGE_LENGTH), nullable=True)
    photo_id = Column(Integer, nullable=True)
    room = Column(String(ROOM_COLUMN_LENGTH), nullable=True)
    author_key_hash = Column(String(64), nullable=True)
    reason = Column(String(20), nullable=False)
    note = Column(String(MAX_REPORT_NOTE_LENGTH), nullable=True)
    created_at = Column(DateTime, nullable=False)


class DjBan(Base):
    """
    DjBan model: a browser or member who can't chat or come into the live rooms, by their
    hashed owner key. nickname is what they were called at the time, for the admin's list.
    """
    __tablename__ = "dj_bans"

    id = Column(Integer, primary_key=True)
    owner_key_hash = Column(String(64), unique=True, nullable=False)
    nickname = Column(String(MAX_DJ_CHAT_NICKNAME_LENGTH), nullable=False)
    created_at = Column(DateTime, nullable=False)

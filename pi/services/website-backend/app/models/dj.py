"""DJ models: recorded sets (public or private) and their cover images, guest djs (logins, photos, sets), live room chat and chat names, and who was in the room."""

import hashlib
import hmac

from app.config import settings
from app.database import Base
from app.schemas import (
    MAX_DJ_CHAT_MESSAGE_LENGTH,
    MAX_DJ_CHAT_NICKNAME_LENGTH,
    MAX_DJ_GUEST_NAME_LENGTH,
    MAX_EMAIL_LENGTH,
)
from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

# a live room's name is a mount without the slash, as long as DjGuest.mount allows
ROOM_COLUMN_LENGTH = 50
# room for the 32 hex characters the backend makes, or a longer one set by hand
STREAM_PASSWORD_COLUMN_LENGTH = 128
# what a private set's access key is an hmac of, with its id after. a prefix so the key
# can't double as anything else signed with the same secret
SET_ACCESS_KEY_PREFIX = "dj-set-access:"
# the same for a waiting dj's photo, with the photo's id after
PHOTO_ACCESS_KEY_PREFIX = "dj-photo-access:"
AUTHOR_ID_PREFIX = "dj-author:"
AUTHOR_ID_LENGTH = 16


def access_key(message: str) -> str:
    """
    An hmac of a message with JWT_SECRET, for a url that has to be unguessable.

    Args:
        message: What the key opens.

    Returns:
        str: 64 hex characters.
    """
    return hmac.new(settings.JWT_SECRET.encode(), message.encode(), hashlib.sha256).hexdigest()


def dj_set_access_key(set_id: int) -> str:
    """
    The key that opens a private set's audio and cover, for the places a login header
    can't go (an <audio> or <img> src). It's an hmac of the set's id with JWT_SECRET, so
    it can't be guessed, and it stops working when JWT_SECRET changes.

    Args:
        set_id: The set's id.

    Returns:
        str: 64 hex characters.
    """
    return access_key(f"{SET_ACCESS_KEY_PREFIX}{set_id}")


def dj_photo_access_key(photo_id: int) -> str:
    """
    The key that opens a waiting dj's photo, so their booth's <img> can show it while
    nobody else can see it. Made like dj_set_access_key.

    Args:
        photo_id: The photo's id, which is never reused.

    Returns:
        str: 64 hex characters.
    """
    return access_key(f"{PHOTO_ACCESS_KEY_PREFIX}{photo_id}")


def author_id(key_hash: str) -> str:
    """
    A public id for whoever's behind a message or a dancer, so people can be blocked and
    reported. Not the hashed key itself: that's their listener id, which plays the stream as them.

    Args:
        key_hash: Their hashed owner key.

    Returns:
        str: AUTHOR_ID_LENGTH hex characters, always the same for the same key.
    """
    return access_key(f"{AUTHOR_ID_PREFIX}{key_hash}")[:AUTHOR_ID_LENGTH]


class DjSet(Base):
    """
    DjSet model: one recorded session from the live dj stream.

    The recorder (app/dj_stream.py) adds the row when a session starts and fills in
    ended_at when it stops, so a row with no ended_at is still being recorded. Too-short
    sessions are deleted instead of finished. All times are naive UTC.

    Attributes:
        id: Unique identifier
        title: Optional name set from the DJ admin page; the site shows the date without one
        description: Optional notes set from the DJ admin page (tracklist, vibe, whatever)
        started_at: When the recording started, or where its kept part starts once its
            dj's trimmed it (POST /dj/sets/{id}/trim), so its chat still lines up
        ended_at: When it stopped (or where its kept part ends), null while recording
        duration_s: Length in seconds, null while recording
        size_bytes: File size, null while recording
        file_path: The mp3, as a container path under DJ_SETS_DIR
        room: The live room it was played in (its mount without the slash). Its chat and
            visits are the ones from that room. Null for sets from when there was one room
        is_private: Hidden from everyone but the djs who played it and the admin.
            A guest sets it on their own sets from their booth. While it's still
            recording it's live for everyone anyway; private starts once it ends
        image: Its cover image (DjSetImage), None until one's uploaded
        guest_link: Which guest dj played it (DjSetGuest), None for Tyler's own sets
        co_dj_links: The other djs who played it with them (DjSetCoDj), in the order added
    """
    __tablename__ = "dj_sets"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=True)
    description = Column(Text, nullable=True)
    started_at = Column(DateTime, nullable=False, index=True)
    ended_at = Column(DateTime, nullable=True)
    duration_s = Column(Integer, nullable=True)
    size_bytes = Column(Integer, nullable=True)
    file_path = Column(String(500), nullable=False)
    room = Column(String(ROOM_COLUMN_LENGTH), nullable=True)
    is_private = Column(Boolean, default=False, nullable=False)

    image = relationship("DjSetImage", uselist=False, cascade="all, delete-orphan")
    guest_link = relationship("DjSetGuest", uselist=False, cascade="all, delete-orphan")
    co_dj_links = relationship("DjSetCoDj", order_by="DjSetCoDj.added_at", cascade="all, delete-orphan")

    @property
    def image_id(self) -> int | None:
        """the cover image's id, or None. it changes with every upload, so it doubles as a cache buster."""
        return self.image.id if self.image else None

    @property
    def dj(self) -> "DjGuest | None":
        """the guest dj who played it, or None for tyler's own."""
        return self.guest_link.guest if self.guest_link else None

    @property
    def co_djs(self) -> list["DjGuest"]:
        """the djs who played it with its dj (a b2b), in the order they were added."""
        return [link.guest for link in self.co_dj_links]

    def is_played_by(self, guest: "DjGuest") -> bool:
        """
        Whether a dj played it, on their own stream or added to someone else's.

        Args:
            guest: The dj.

        Returns:
            bool: True if it's their set or they're one of its co-djs.
        """
        played_by = [self.dj, *self.co_djs]
        return any(dj is not None and dj.id == guest.id for dj in played_by)

    @property
    def access_key(self) -> str | None:
        """
        the key for a private set's audio and cover urls, None for a public one. only
        ever goes out to whoever can see the set (its djs and the admin): public
        endpoints never return a private set.
        """
        return dj_set_access_key(self.id) if self.is_private else None


class DjSetImage(Base):
    """
    DjSetImage model: a recorded set's cover image, uploaded from the DJ admin page.

    Its own table rather than columns on dj_sets, since create_all makes new tables on
    startup but never adds columns to existing ones. One per set: uploading another
    replaces it (new row, new id). Files live under DJ_SETS_DIR/images, a folder per set.

    Attributes:
        id: Unique identifier, new for every upload
        set_id: The set it's the cover of
        file_path: The image, relative to the images folder
        thumbnail_path: Its thumbnail, null if making one failed
        width: Width in pixels
        height: Height in pixels
        mime_type: Its content type, like image/jpeg
        created_at: When it was uploaded
    """
    __tablename__ = "dj_set_images"
    # the site caches an image by its id for good, so an id must never come back. plain
    # sqlite rowids reuse the top one after it's deleted, which replacing an image does
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True, index=True)
    set_id = Column(Integer, ForeignKey("dj_sets.id"), nullable=False, unique=True, index=True)
    file_path = Column(String(500), nullable=False)
    thumbnail_path = Column(String(500), nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    mime_type = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class DjGuest(Base):
    """
    DjGuest model: a dj who streams to the den, and their login. Everyone who plays here
    is one, Tyler included; "guest" is only the table's old name.

    Tyler's own profile is linked to the admin account (user_id): he logs in with the
    admin login, has no dj login or stream password of his own, and streams to
    DJ_STREAM_MOUNT (/live) with icecast's own password, so the watcher credits /live to
    him (scripts/create_dj_guest.py --admin makes it, and claims every set with no dj).

    Anyone else makes an account on the site (POST /dj/guests/signup), which is a row with
    is_active off and no approved_at. While it waits they can log in to their own profile
    and nothing else: no stream password, no tailscale invite, nothing public. Tyler
    approves it from the DJ admin page, which turns it on and makes their stream password. Each one streams to their own icecast mount
    (their handle) with that password, which icecast checks with the backend
    (POST /dj/guests/stream-auth), so the stream watcher knows whose set it is by which
    mount's live. Their login gets tokens with the "dj" scope: they can edit their own
    profile and sets, and send live alerts while they're on air, nothing else (see
    app/dependencies.py). Kept out of the users table so it can never pass for the admin.
    scripts/create_dj_guest.py can make or fix one by hand.

    Attributes:
        id: Unique identifier
        username: What they log in with, lowercase (their handle, for anyone who signed up)
        hashed_password: bcrypt hash, never the password itself
        name: What the site calls them, like "Tracepoint"
        mount: Their icecast mount without the slash, like "tracepoint". Also their handle:
            their profile page's address. Tyler's is only his handle: he streams to /live
        bio: A bit about them, shown on their sets and profile; null for none
        email: How to reach them (the approval email goes here); null for none
        links: Their profile's links, a list of {"label", "url"}; null for none
        signup_note: What they wrote when they asked to join, for Tyler; null for none
        stream_password: What their butt sends to their mount, random hex. Kept as it is,
            not hashed, since their booth shows it to them; null until approved
        is_active: False while their request's waiting, or when Tyler's turned them off.
            Off means their mount neither connects nor counts as live, and turned off means
            no login either
        approved_at: When Tyler approved them, null while their request's waiting
        user_id: The admin account this is the dj profile of (Tyler's), null for everyone else
        member_id: Their den account (DenMember), null for a dj who's never logged in to the app
        setup_done: The setup steps they've ticked off by hand in their booth, a list of
            step names (DjGuestSetupUpdate); null for none
        first_connected_at: When icecast first let their butt in, naive UTC, which is how
            their booth knows tailscale and butt's settings work; null until then
        created_at: When the login (or request) was made
        photo: Their photo (DjGuestPhoto), None until they upload one
    """
    __tablename__ = "dj_guests"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    name = Column(String(MAX_DJ_GUEST_NAME_LENGTH), nullable=False)
    mount = Column(String(50), unique=True, nullable=False)
    bio = Column(Text, nullable=True)
    email = Column(String(MAX_EMAIL_LENGTH), nullable=True)
    links = Column(JSON, nullable=True)
    signup_note = Column(Text, nullable=True)
    stream_password = Column(String(STREAM_PASSWORD_COLUMN_LENGTH), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    approved_at = Column(DateTime, nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=True)
    member_id = Column(Integer, ForeignKey("den_members.id"), unique=True, nullable=True)
    setup_done = Column(JSON, nullable=True)
    first_connected_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    photo = relationship("DjGuestPhoto", uselist=False, cascade="all, delete-orphan")
    member = relationship("DenMember", back_populates="dj")

    @property
    def handle(self) -> str:
        """their handle: what their profile page is found by. it's their mount column."""
        return self.mount

    @property
    def is_admin_dj(self) -> bool:
        """whether it's the admin's (tyler's) own profile, which streams to /live and logs in as the admin."""
        return self.user_id is not None

    @property
    def is_waiting(self) -> bool:
        """whether tyler hasn't approved them yet."""
        return self.approved_at is None

    @property
    def tailscale_invite_url(self) -> str | None:
        """
        the fart-pi share invite for them: one reusable link everyone gets, from config.
        None until it's set, and always while they're waiting: anyone can make an account,
        so the invite can't go out before tyler's approved it.
        """
        if self.is_waiting:
            return None
        return settings.DJ_GUEST_TAILSCALE_INVITE_URL or None

    @property
    def has_stream_password(self) -> bool:
        """whether they've got a stream password yet (the admin's list doesn't show it)."""
        return self.stream_password is not None

    @property
    def photo_id(self) -> int | None:
        """the photo's id, or None. it changes with every upload, so it doubles as a cache buster."""
        return self.photo.id if self.photo else None

    @property
    def photo_key(self) -> str | None:
        """opens their photo while they're waiting, since it isn't public yet. None once approved, or without a photo."""
        return dj_photo_access_key(self.photo.id) if self.photo and self.is_waiting else None


class DjGuestPhoto(Base):
    """
    DjGuestPhoto model: a guest dj's photo, uploaded from their page. The site shows it
    in place of a cover on their sets that haven't got one.

    One per guest: uploading another replaces it (new row, new id). Files live under
    DJ_SETS_DIR/guest-photos, a folder per guest.

    Attributes:
        id: Unique identifier, new for every upload
        guest_id: Whose photo it is
        file_path: The image, relative to the guest photos folder
        thumbnail_path: Its thumbnail, null if making one failed
        width: Width in pixels
        height: Height in pixels
        mime_type: Its content type, like image/jpeg
        created_at: When it was uploaded
    """
    __tablename__ = "dj_guest_photos"
    # cached by id for good, like set covers, so an id must never come back
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True, index=True)
    guest_id = Column(Integer, ForeignKey("dj_guests.id"), nullable=False, unique=True, index=True)
    file_path = Column(String(500), nullable=False)
    thumbnail_path = Column(String(500), nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    mime_type = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class DjSetGuest(Base):
    """
    DjSetGuest model: a set a guest dj played. Its own table rather than a column on
    dj_sets, since create_all never adds columns to existing tables. A set without a row
    here is Tyler's. Added by the stream watcher when it starts recording a guest's mount.

    Attributes:
        set_id: The set
        guest_id: The guest dj who played it
        alert_sent_at: When the guest sent a live alert for it (naive UTC), null until
            then. Guests get one per set
        guest: The guest dj (DjGuest)
    """
    __tablename__ = "dj_set_guests"

    set_id = Column(Integer, ForeignKey("dj_sets.id"), primary_key=True)
    guest_id = Column(Integer, ForeignKey("dj_guests.id"), nullable=False, index=True)
    alert_sent_at = Column(DateTime, nullable=True)

    guest = relationship("DjGuest")


class DjSetCoDj(Base):
    """
    DjSetCoDj model: another dj who played a set, added by whoever's stream it was on (a
    b2b off one pair of decks). It's on their page and in their booth too, but stays its
    own dj's (DjSetGuest) to edit, delete and send alerts for.

    Attributes:
        set_id: The set
        guest_id: The dj who was added
        added_at: When they were added, naive UTC. They're named in this order
        guest: The dj (DjGuest)
    """
    __tablename__ = "dj_set_co_djs"

    set_id = Column(Integer, ForeignKey("dj_sets.id"), primary_key=True)
    guest_id = Column(Integer, ForeignKey("dj_guests.id"), primary_key=True, index=True)
    added_at = Column(DateTime, nullable=False)

    guest = relationship("DjGuest")


class DjChatMessage(Base):
    """
    DjChatMessage model: one message in the opium den's live room chat.

    Anonymous like the public square: a nickname the chatter picks, no account. Messages
    can only be sent in a live room while its stream's on (routers/dj_chat.py). Each room
    reads back its own recent window, so each session's chat reads as its own room. They're
    kept for good: a recorded set's chat is the messages sent in its room while it was on,
    matched by room and time (GET /dj/sets/{id}/chat). Times are naive UTC like the dj sets
    they sit next to.

    Attributes:
        id: Unique identifier, increasing, so clients poll for anything after the last one
        nickname: The display name the chatter picked
        content: The message, one line
        room: The live room it was sent in, null for messages from when there was one room
        author_key_hash: The sending browser's (or member's) hashed owner key, null for older ones
        created_at: When it was sent
    """
    __tablename__ = "dj_chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    nickname = Column(String(MAX_DJ_CHAT_NICKNAME_LENGTH), nullable=False)
    content = Column(String(MAX_DJ_CHAT_MESSAGE_LENGTH), nullable=False)
    room = Column(String(ROOM_COLUMN_LENGTH), nullable=True)
    author_key_hash = Column(String(64), nullable=True, index=True)
    created_at = Column(DateTime, nullable=False, index=True)

    @property
    def author_id(self) -> str | None:
        """who sent it, for blocking them, or None for older ones."""
        return author_id(self.author_key_hash) if self.author_key_hash else None


class DjChatName(Base):
    """
    DjChatName model: a live room chat name, held by one browser for one live session.

    The first message sent with a name during a session claims it for that browser's
    secret key; for the rest of that session only that key can send as it
    (routers/dj_chat.py). Each live room's session is its own, so a name's free again in
    the next session, and a session's claims are deleted once it's no longer on air. Names match ignoring case, so "KYLE" can't pass
    for "kyle". Only a hash of the key is stored.

    Attributes:
        id: Unique identifier
        session_started_at: When the live session the claim belongs to started (the
            stream watcher's started_at), naive UTC
        name_key: The name lowercased, what matching is done on
        owner_key_hash: sha256 hex of the owning browser's key
        created_at: When it was claimed, naive UTC
    """
    __tablename__ = "dj_chat_names"
    __table_args__ = (UniqueConstraint("session_started_at", "name_key", name="uq_dj_chat_names_session_name"),)

    id = Column(Integer, primary_key=True, index=True)
    session_started_at = Column(DateTime, nullable=False, index=True)
    name_key = Column(String(MAX_DJ_CHAT_NICKNAME_LENGTH), nullable=False)
    owner_key_hash = Column(String(64), nullable=False)
    created_at = Column(DateTime, nullable=False)


class DjRoomVisit(Base):
    """
    DjRoomVisit model: someone being in the opium den's live room during a live set, so
    the set's page can show who was there as it replays.

    One row from when a browser comes into the room (or changes its name) until it leaves
    or stops checking in; last_seen_at moves along with each check-in
    (routers/dj_room.py). Like the chat, a set's visitors are the visits in its room
    overlapping its time (GET /dj/sets/{id}/people). Times are naive UTC.

    Attributes:
        id: Unique identifier
        nickname: Their chat name
        avatar: Their character number in the room, 0 up
        room: The live room they were in, null for visits from when there was one room
        author_key_hash: Their hashed owner key, null for older ones
        joined_at: When they came in
        last_seen_at: Their latest check-in, or when they left
    """
    __tablename__ = "dj_room_visits"

    id = Column(Integer, primary_key=True, index=True)
    nickname = Column(String(MAX_DJ_CHAT_NICKNAME_LENGTH), nullable=False)
    avatar = Column(Integer, nullable=False)
    room = Column(String(ROOM_COLUMN_LENGTH), nullable=True)
    author_key_hash = Column(String(64), nullable=True, index=True)
    joined_at = Column(DateTime, nullable=False, index=True)
    last_seen_at = Column(DateTime, nullable=False, index=True)


class DjRoomPhoto(Base):
    """
    DjRoomPhoto model: a picture someone uploaded to stand in the live room as, instead of
    one of the dancing characters.

    Uploaded from the room's way in while a set's live (routers/dj_room.py) and owned by
    the uploading browser's key, so only that browser can come in as it. The admin can
    remove one from the DJ admin page, which takes it off whoever's using it and out of replays.
    Files live under DJ_SETS_DIR/room-photos. Rows are never reused, since the site caches
    a photo by its id for good.

    Attributes:
        id: Unique identifier, never reused
        owner_key_hash: sha256 hex of the uploading browser's key
        file_path: The image, relative to the room photos folder
        thumbnail_path: Its thumbnail (what the room shows), null if making one failed
        width: Width in pixels
        height: Height in pixels
        mime_type: Its content type, like image/jpeg
        created_at: When it was uploaded, naive UTC
    """
    __tablename__ = "dj_room_photos"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True, index=True)
    owner_key_hash = Column(String(64), nullable=False, index=True)
    file_path = Column(String(500), nullable=False)
    thumbnail_path = Column(String(500), nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    mime_type = Column(String(100), nullable=True)
    created_at = Column(DateTime, nullable=False)


class DjRoomVisitPhoto(Base):
    """
    DjRoomVisitPhoto model: the photo someone stood in the room as during one visit, so
    replays show it. Its own table rather than a column on dj_room_visits, since
    create_all makes new tables on startup but never adds columns to existing ones. A
    visit without a row here was one of the characters (its avatar number).

    Attributes:
        visit_id: The visit
        photo_id: The photo
    """
    __tablename__ = "dj_room_visit_photos"

    visit_id = Column(Integer, ForeignKey("dj_room_visits.id"), primary_key=True)
    photo_id = Column(Integer, ForeignKey("dj_room_photos.id"), nullable=False, index=True)

"""DJ schemas: sets, guest djs, live room chat and the live room."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

# DJ Stream Schemas
MAX_DJ_SET_TITLE_LENGTH = 200


MAX_DJ_SET_DESCRIPTION_LENGTH = 5000


# guest djs: the name the site shows, and the bit about them
MAX_DJ_GUEST_NAME_LENGTH = 40


MAX_DJ_GUEST_BIO_LENGTH = 1000


class DjGuestPublic(BaseModel):
    """
    A guest dj as the site shows them, on their live stream and their sets. Tyler's own
    stream and sets have no dj (null), since it's his den. handle is what their profile
    page is found by (opiumden.live/dj?name=<handle>), and also their icecast mount.
    """
    id: int
    name: str
    handle: str
    bio: str | None = None
    photo_id: int | None = Field(None, description="their photo, changes with every upload; null without one")

    model_config = ConfigDict(from_attributes=True)


# a live room's name is its icecast mount without the slash (DjGuest.mount's column is 50 long)
MAX_DJ_ROOM_NAME_LENGTH = 50


class DjLiveStream(BaseModel):
    """
    One dj on air, in their own live room. room is the room's name (their mount without
    the slash, "live" for Tyler's), which the room, chat, trace and stream endpoints take.
    started_at is when butt connected (naive UTC), listeners is how many people the public
    relay is serving it to. set_id is the set being recorded, and image_id its cover image
    if one's been uploaded yet.
    """
    room: str
    started_at: datetime | None = None
    listeners: int
    set_id: int | None = None
    image_id: int | None = None
    dj: DjGuestPublic | None = Field(None, description="the dj on air, null for /live before tyler has a dj profile")
    co_djs: list[DjGuestPublic] = Field(default_factory=list, description="the djs playing with them, in the order added")


class DjStreamStatus(BaseModel):
    """
    Who's on air. live is whether anyone is, listeners how many the relay is serving in
    every room together, and streams each live room, the earliest to go live first.
    """
    live: bool
    listeners: int
    streams: list[DjLiveStream]


class DjSetRead(BaseModel):
    """
    A finished recorded set. A private one only ever goes to its djs and the admin,
    with access_key for its audio and cover urls (?key=).
    """
    id: int
    title: str | None = None
    description: str | None = None
    started_at: datetime
    ended_at: datetime
    duration_s: int
    size_bytes: int
    image_id: int | None = Field(None, description="its cover image, changes with every upload")
    dj: DjGuestPublic | None = Field(None, description="the guest dj who played it, null for tyler's")
    co_djs: list[DjGuestPublic] = Field(default_factory=list, description="the djs who played it with them, in the order added")
    is_private: bool = False
    access_key: str | None = Field(None, description="opens a private set's audio and cover (?key=), null when it's public")

    model_config = ConfigDict(from_attributes=True)


class DjSetImageRead(BaseModel):
    """A set's cover image, as uploading one answers."""
    id: int
    set_id: int
    width: int | None = None
    height: int | None = None

    model_config = ConfigDict(from_attributes=True)


class DjSetUpdate(BaseModel):
    """
    Editing a set's title, description and whether it's private. Only the fields sent
    are changed. A blank or null title or description clears it: no title shows the date,
    no description shows nothing. A null is_private is ignored. Only a guest dj's sets can
    be private.
    """
    title: str | None = Field(None, max_length=MAX_DJ_SET_TITLE_LENGTH)
    description: str | None = Field(None, max_length=MAX_DJ_SET_DESCRIPTION_LENGTH)
    is_private: bool | None = None


class DjSetTrim(BaseModel):
    """
    Trimming a set: the part to keep, in seconds into its recording as it is now.
    Everything before start_s and after end_s is cut off for good.
    """
    start_s: float = Field(..., ge=0)
    end_s: float = Field(..., gt=0)


# DJ live room chat. short on purpose: it's a chat next to a stream, not a forum
MAX_DJ_CHAT_NICKNAME_LENGTH = 24


MAX_DJ_CHAT_MESSAGE_LENGTH = 280


# the browser's secret key that owns its chat name (a uuid, 36 characters). bounds leave
# room for other random formats without letting anyone post a novel
MIN_DJ_CHAT_OWNER_KEY_LENGTH = 16


MAX_DJ_CHAT_OWNER_KEY_LENGTH = 128


def _one_line(value: str) -> str:
    """
    Squashes whitespace runs (newlines included) to single spaces and trims the ends.

    Args:
        value: Raw text from the client.

    Returns:
        str: The text on one line.
    """
    return " ".join(value.split())


class DjChatMessageCreate(BaseModel):
    """
    A chat message from the live room. The nickname and message are squashed onto one line
    and trimmed before the length checks, so a message of only spaces is rejected as
    empty. owner_key is the random secret the browser keeps, which owns the nickname once
    it's used (see routers/dj_chat.py). room is the live room it's sent in.
    """
    nickname: str = Field(..., max_length=MAX_DJ_CHAT_NICKNAME_LENGTH)
    content: str = Field(..., max_length=MAX_DJ_CHAT_MESSAGE_LENGTH)
    owner_key: str = Field(..., min_length=MIN_DJ_CHAT_OWNER_KEY_LENGTH, max_length=MAX_DJ_CHAT_OWNER_KEY_LENGTH)
    room: str = Field(..., max_length=MAX_DJ_ROOM_NAME_LENGTH, description="the live room it's sent in")

    @field_validator("nickname", "content", mode="before")
    @classmethod
    def squash_to_one_line(cls, value: object) -> object:
        """trims and flattens strings; anything else is left for the type check to reject."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("nickname", "content")
    @classmethod
    def not_blank(cls, value: str) -> str:
        """rejects fields that were empty or only whitespace."""
        if not value:
            raise ValueError("can't be empty -- type something first")
        return value


# how many characters there are to pick from in the live room (app/dj_room.py's ROOM_CHARACTER_COUNT)
DJ_ROOM_CHARACTER_COUNT = 12


class DjRoomCheckIn(BaseModel):
    """
    A browser saying it's in a live room, under this chat name and look. Sent every few
    seconds while the room's open (see routers/dj_room.py). The name's squashed and
    trimmed like a chat message's. avatar asks for a character, photo_id for one of this
    browser's uploaded photos (it wins over avatar); with neither they keep whatever
    they had, or get the lowest free character.
    """
    nickname: str = Field(..., max_length=MAX_DJ_CHAT_NICKNAME_LENGTH)
    owner_key: str = Field(..., min_length=MIN_DJ_CHAT_OWNER_KEY_LENGTH, max_length=MAX_DJ_CHAT_OWNER_KEY_LENGTH)
    room: str = Field(..., max_length=MAX_DJ_ROOM_NAME_LENGTH, description="the live room it's in")
    avatar: int | None = Field(None, ge=0, lt=DJ_ROOM_CHARACTER_COUNT)
    photo_id: int | None = Field(None, ge=1)

    @field_validator("nickname", mode="before")
    @classmethod
    def squash_to_one_line(cls, value: object) -> object:
        """trims and flattens strings; anything else is left for the type check to reject."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("nickname")
    @classmethod
    def not_blank(cls, value: str) -> str:
        """rejects a name that was empty or only whitespace."""
        if not value:
            raise ValueError("can't be empty -- pick a name first")
        return value


class DjRoomLeave(BaseModel):
    """A browser leaving a live room."""
    owner_key: str = Field(..., min_length=MIN_DJ_CHAT_OWNER_KEY_LENGTH, max_length=MAX_DJ_CHAT_OWNER_KEY_LENGTH)
    room: str = Field(..., max_length=MAX_DJ_ROOM_NAME_LENGTH)


class DjRoomPerson(BaseModel):
    """Someone in the live room."""
    nickname: str
    avatar: int = Field(..., description="unique in the room. under 12 it's their character; photos get 12 up")
    photo_id: int | None = Field(None, description="the photo they're standing in as, null for a character")
    author_id: str = Field(..., description="the same as on their chat messages, for blocking and reporting them")

    model_config = ConfigDict(from_attributes=True)


class DjRoom(BaseModel):
    """Who's in a live room right now, in the order they came in."""
    people: list[DjRoomPerson]


class DjRoomPhotoRead(BaseModel):
    """A photo someone uploaded to stand in the live room as."""
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DjSetVisit(BaseModel):
    """
    Someone's stay in the live room during a recorded set, placed on the set's timeline
    like its chat, so the set's page can show who was there as it replays.
    """
    nickname: str
    avatar: int = Field(..., description="their number in the room. under 12 it's their character")
    photo_id: int | None = Field(None, description="the photo they stood in as, null for a character (or if it's been removed)")
    author_id: str | None = Field(None, description="who they were, for blocking them. null for older visits")
    from_s: float = Field(..., description="when they came in, seconds into the recording")
    to_s: float = Field(..., description="when they left, seconds into the recording")


class DjChatMessageRead(BaseModel):
    """A chat message as the room shows it. created_at is naive UTC."""
    id: int
    nickname: str
    content: str
    created_at: datetime
    author_id: str | None = Field(None, description="who sent it, for blocking them. null for older messages")

    model_config = ConfigDict(from_attributes=True)


class DjSetChatMessage(DjChatMessageRead):
    """
    A chat message from during a recorded set, placed on the set's timeline. offset_s is
    how far into the recording it belongs: when it was sent, less the set's start and the
    few seconds listeners hear the stream behind the decks.
    """
    offset_s: float


class DjSetWaveform(BaseModel):
    """A recorded set's loudness over time, for drawing its waveform."""
    peaks: list[float] = Field(..., description="evenly spread over the set, each 0 to 1 (1 is the loudest moment)")


class DjLiveTrace(BaseModel):
    """
    A live room's set's loudness so far, measured as it streams, for drawing it while it's
    on. The first bar starts when the recording did (a few seconds after its started_at in
    /dj/status), and they run back to back from there.
    """
    live: bool
    interval_s: float = Field(..., description="how many seconds of the set each bar covers")
    peaks: list[float] = Field(..., description="oldest first, each 0 to 1 (1 is the loudest moment so far). empty off air")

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
    stream and sets have no dj (null), since it's his den.
    """
    id: int
    name: str
    bio: str | None = None
    photo_id: int | None = Field(None, description="their photo, changes with every upload; null without one")

    model_config = ConfigDict(from_attributes=True)


class DjGuestMe(DjGuestPublic):
    """A guest dj's own profile, for their page: plus their login and the mount their butt sends to."""
    username: str
    mount: str


# guest dj passwords: long enough to not be guessable, short enough to type on a phone
MIN_DJ_GUEST_PASSWORD_LENGTH = 8


MAX_DJ_GUEST_PASSWORD_LENGTH = 128


class DjGuestPasswordChange(BaseModel):
    """A guest dj changing their own password: the one they have now, and the new one."""
    current_password: str = Field(..., max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)
    new_password: str = Field(..., min_length=MIN_DJ_GUEST_PASSWORD_LENGTH, max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)


class DjGuestUpdate(BaseModel):
    """
    A guest dj editing their profile. Only the fields sent change. The name's squashed
    onto one line and can't be blank; a blank or null bio clears it.
    """
    name: str | None = Field(None, max_length=MAX_DJ_GUEST_NAME_LENGTH)
    bio: str | None = Field(None, max_length=MAX_DJ_GUEST_BIO_LENGTH)

    @field_validator("name", mode="before")
    @classmethod
    def name_on_one_line(cls, value: object) -> object:
        """trims and flattens the name; anything else is left for the type check."""
        return " ".join(value.split()) if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str | None) -> str | None:
        """rejects a name that was empty or only whitespace (leave it out to keep it)."""
        if value is not None and not value:
            raise ValueError("can't be empty -- the site needs something to call you")
        return value

    @field_validator("bio", mode="before")
    @classmethod
    def trim_bio(cls, value: object) -> object:
        """trims the bio's ends, keeping its line breaks."""
        return value.strip() if isinstance(value, str) else value


class DjStreamStatus(BaseModel):
    """
    Whether the dj stream is on air. started_at is when butt connected (naive UTC),
    listeners is how many people the public relay is serving right now. set_id is the set
    being recorded, and image_id its cover image if one's been uploaded yet.
    """
    live: bool
    started_at: datetime | None = None
    listeners: int
    set_id: int | None = None
    image_id: int | None = None
    dj: DjGuestPublic | None = Field(None, description="the guest dj on air, null when it's tyler (or off air)")


class DjSetRead(BaseModel):
    """A finished recorded set."""
    id: int
    title: str | None = None
    description: str | None = None
    started_at: datetime
    ended_at: datetime
    duration_s: int
    size_bytes: int
    image_id: int | None = Field(None, description="its cover image, changes with every upload")
    dj: DjGuestPublic | None = Field(None, description="the guest dj who played it, null for tyler's")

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
    Editing a set's title and description. Only the fields sent are changed. Blank or
    null clears one: no title shows the date, no description shows nothing.
    """
    title: str | None = Field(None, max_length=MAX_DJ_SET_TITLE_LENGTH)
    description: str | None = Field(None, max_length=MAX_DJ_SET_DESCRIPTION_LENGTH)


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
    it's used (see routers/dj_chat.py).
    """
    nickname: str = Field(..., max_length=MAX_DJ_CHAT_NICKNAME_LENGTH)
    content: str = Field(..., max_length=MAX_DJ_CHAT_MESSAGE_LENGTH)
    owner_key: str = Field(..., min_length=MIN_DJ_CHAT_OWNER_KEY_LENGTH, max_length=MAX_DJ_CHAT_OWNER_KEY_LENGTH)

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
    A browser saying it's in the live room, under this chat name and look. Sent every few
    seconds while the room's open (see routers/dj_room.py). The name's squashed and
    trimmed like a chat message's. avatar asks for a character, photo_id for one of this
    browser's uploaded photos (it wins over avatar); with neither they keep whatever
    they had, or get the lowest free character.
    """
    nickname: str = Field(..., max_length=MAX_DJ_CHAT_NICKNAME_LENGTH)
    owner_key: str = Field(..., min_length=MIN_DJ_CHAT_OWNER_KEY_LENGTH, max_length=MAX_DJ_CHAT_OWNER_KEY_LENGTH)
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
    """A browser leaving the live room."""
    owner_key: str = Field(..., min_length=MIN_DJ_CHAT_OWNER_KEY_LENGTH, max_length=MAX_DJ_CHAT_OWNER_KEY_LENGTH)


class DjRoomPerson(BaseModel):
    """Someone in the live room."""
    nickname: str
    avatar: int = Field(..., description="unique in the room. under 12 it's their character; photos get 12 up")
    photo_id: int | None = Field(None, description="the photo they're standing in as, null for a character")

    model_config = ConfigDict(from_attributes=True)


class DjRoom(BaseModel):
    """Who's in the live room right now, in the order they came in."""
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
    from_s: float = Field(..., description="when they came in, seconds into the recording")
    to_s: float = Field(..., description="when they left, seconds into the recording")


class DjChatMessageRead(BaseModel):
    """A chat message as the room shows it. created_at is naive UTC."""
    id: int
    nickname: str
    content: str
    created_at: datetime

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
    The live set's loudness so far, measured as it streams, for drawing it while it's on.
    The first bar starts when the recording did (a few seconds after started_at in
    /dj/status), and they run back to back from there.
    """
    live: bool
    interval_s: float = Field(..., description="how many seconds of the set each bar covers")
    peaks: list[float] = Field(..., description="oldest first, each 0 to 1 (1 is the loudest moment so far). empty off air")

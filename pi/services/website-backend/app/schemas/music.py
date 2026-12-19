"""Music library schemas: logins, songs, tags, playlists, saved mixes and downloads."""

from datetime import datetime
from typing import Annotated, Literal

from app.schemas.dj import _one_line
from pydantic import AfterValidator, BaseModel, ConfigDict, Field

MIN_MUSIC_PASSWORD_LENGTH = 8
# bcrypt refuses more than 72 bytes
MAX_MUSIC_PASSWORD_BYTES = 72
MAX_BULK_SONGS = 5000
MIN_ENERGY, MAX_ENERGY = 1, 5

MusicTagKind = Literal["genre", "activity", "listening", "other"]
MusicVocals = Literal["vocal", "instrumental"]
MusicSound = Literal["electronic", "acoustic"]
MusicDownloadStatus = Literal["queued", "running", "done", "failed", "cancelled"]
Energy = Annotated[int, Field(ge=MIN_ENERGY, le=MAX_ENERGY)]


def _not_blank(value: str) -> str:
    """squashes onto one line and refuses an empty one."""
    line = _one_line(value)
    if not line:
        raise ValueError("can't be blank")
    return line


def _fits_bcrypt(value: str) -> str:
    if len(value.encode()) > MAX_MUSIC_PASSWORD_BYTES:
        raise ValueError(f"password's too long -- keep it under {MAX_MUSIC_PASSWORD_BYTES} characters")
    return value


Line = Annotated[str, AfterValidator(_not_blank)]
Password = Annotated[str, Field(min_length=MIN_MUSIC_PASSWORD_LENGTH), AfterValidator(_fits_bcrypt)]


class _Read(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class MusicMemberRead(_Read):
    id: int
    name: str
    username: str
    is_admin: bool
    is_active: bool


class MusicMe(MusicMemberRead):
    """media_key goes in audio and art urls, since an <audio> or <img> can't send a login."""
    media_key: str


class MusicMemberCreate(BaseModel):
    name: Line = Field(max_length=50)
    username: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*$", max_length=50)
    password: Password


class MusicMemberUpdate(BaseModel):
    is_active: bool | None = None
    password: Password | None = None


class MusicPasswordChange(BaseModel):
    current_password: Annotated[str, AfterValidator(_fits_bcrypt)]
    new_password: Password


class MusicTagCreate(BaseModel):
    kind: MusicTagKind
    name: Line = Field(max_length=40)


class MusicTagRead(_Read):
    id: int
    kind: MusicTagKind
    name: str


class MusicSongRead(_Read):
    id: int
    title: str
    artist: str
    album: str | None
    duration_s: float
    size_bytes: int
    source: str
    art_version: int | None
    energy: int | None
    vocals: MusicVocals | None
    sound: MusicSound | None
    tag_ids: list[int]
    added_by_id: int
    added_at: datetime


class MusicSongUpdate(BaseModel):
    title: Line | None = Field(None, max_length=300)
    artist: Line | None = Field(None, max_length=300)
    album: str | None = Field(None, max_length=300)


class MusicSongsTag(BaseModel):
    """Tagging one song or many. Only the fields sent change; null clears energy, vocals or sound."""
    song_ids: list[int] = Field(min_length=1, max_length=MAX_BULK_SONGS)
    energy: Energy | None = None
    vocals: MusicVocals | None = None
    sound: MusicSound | None = None
    add_tag_ids: list[int] = []
    remove_tag_ids: list[int] = []


class MusicMixRules(BaseModel):
    """
    What a mix plays. A song matches when it has one of the picks in every group that has
    any: energy, vocals, sound, and each kind of tag.
    """
    energy: list[Energy] = []
    vocals: list[MusicVocals] = []
    sound: list[MusicSound] = []
    tag_ids: list[int] = []


class MusicPlaylistCreate(BaseModel):
    name: Line = Field(max_length=100)
    song_ids: list[int] = Field([], max_length=MAX_BULK_SONGS)
    rules: MusicMixRules | None = None


class MusicPlaylistUpdate(BaseModel):
    name: Line | None = Field(None, max_length=100)
    song_ids: list[int] | None = Field(None, max_length=MAX_BULK_SONGS)
    rules: MusicMixRules | None = None


class MusicPlaylistAdd(BaseModel):
    song_ids: list[int] = Field(min_length=1, max_length=MAX_BULK_SONGS)


class MusicPlaylistRead(_Read):
    id: int
    name: str
    owner_id: int
    owner: MusicMemberRead
    rules: MusicMixRules | None
    song_ids: list[int]


class MusicDownloadCreate(BaseModel):
    url: str = Field(max_length=500)


class MusicDownloadFailure(BaseModel):
    title: str
    artist: str
    reason: str


class MusicDownloadRead(_Read):
    id: int
    member: MusicMemberRead
    url: str
    name: str | None
    status: MusicDownloadStatus
    total: int
    added: int
    already_had: int
    failures: list[MusicDownloadFailure]
    error: str | None
    created_at: datetime

"""Music library models: songs, their tags, playlists and saved mixes, downloads, and who can log in to it."""

from app.database import Base
from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

music_song_tags = Table(
    "music_song_tags",
    Base.metadata,
    Column("song_id", Integer, ForeignKey("music_songs.id"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("music_tags.id"), primary_key=True, index=True),
)


class MusicMember(Base):
    """
    Someone with a login to the library. Tyler's row is linked to the admin account
    (user_id), has no password of its own, and is made the first time he opens the library.
    Members are turned off, never deleted, so a token's id can't end up someone else's.
    """
    __tablename__ = "music_members"

    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    name = Column(String(50), nullable=False)
    hashed_password = Column(String(255), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    @property
    def is_admin(self) -> bool:
        return self.user_id is not None


class MusicTag(Base):
    """A tag with many values per song. kind is what it's grouped under (MusicTagKind)."""
    __tablename__ = "music_tags"
    __table_args__ = (UniqueConstraint("kind", "name", name="uq_music_tags_kind_name"),)

    id = Column(Integer, primary_key=True)
    kind = Column(String(20), nullable=False)
    name = Column(String(40), nullable=False)


class MusicSong(Base):
    """
    One song. file_path is relative to MUSIC_DIR/songs and stays put when the title's
    edited, so rekordbox and navidrome don't lose it. Only replacing the file changes it.

    energy is 1-5; vocals and sound are either-or (MusicVocals, MusicSound); null means
    nobody's said yet. spotify_id is the track it was downloaded for. source is where the
    file's from: "youtube" ones are worth replacing with a bought copy.
    """
    __tablename__ = "music_songs"
    # art and audio urls are cached by id, so a deleted song's id can't come back
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    title = Column(String(300), nullable=False)
    artist = Column(String(300), nullable=False)
    album = Column(String(300), nullable=True)
    duration_s = Column(Float, nullable=False)
    file_path = Column(String(500), unique=True, nullable=False)
    size_bytes = Column(Integer, nullable=False)
    sha256 = Column(String(64), index=True, nullable=False)
    source = Column(String(20), nullable=False)
    spotify_id = Column(String(22), index=True, nullable=True)
    art_version = Column(Integer, nullable=True)
    energy = Column(Integer, nullable=True)
    vocals = Column(String(20), nullable=True)
    sound = Column(String(20), nullable=True)
    added_by_id = Column(Integer, ForeignKey("music_members.id"), nullable=False)
    added_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    tags = relationship("MusicTag", secondary=music_song_tags)
    added_by = relationship("MusicMember")

    @property
    def tag_ids(self) -> list[int]:
        return [tag.id for tag in self.tags]


class MusicPlaylist(Base):
    """
    A playlist, or a saved mix when it has rules (MusicMixRules): a mix has no songs of its
    own, the site works out what matches. Everyone sees them all; only the owner edits.
    """
    __tablename__ = "music_playlists"

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("music_members.id"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    rules = Column(JSON(none_as_null=True), nullable=True)
    # the spotify playlist it was pulled from, so pulling that again adds to this one
    spotify_id = Column(String(22), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    owner = relationship("MusicMember")
    entries = relationship("MusicPlaylistSong", order_by="MusicPlaylistSong.position", cascade="all, delete-orphan")

    @property
    def song_ids(self) -> list[int]:
        return [entry.song_id for entry in self.entries]


class MusicPlaylistSong(Base):
    __tablename__ = "music_playlist_songs"

    playlist_id = Column(Integer, ForeignKey("music_playlists.id"), primary_key=True)
    song_id = Column(Integer, ForeignKey("music_songs.id"), primary_key=True, index=True)
    position = Column(Integer, nullable=False)


class MusicDownload(Base):
    """
    A spotify link someone asked for, and how getting its songs went (app/music_downloads.py).
    failures is a list of {"title", "artist", "reason"}.
    """
    __tablename__ = "music_downloads"

    id = Column(Integer, primary_key=True)
    member_id = Column(Integer, ForeignKey("music_members.id"), nullable=False)
    url = Column(String(200), nullable=False)
    name = Column(String(200), nullable=True)
    status = Column(String(20), nullable=False, index=True)
    total = Column(Integer, default=0, nullable=False)
    added = Column(Integer, default=0, nullable=False)
    already_had = Column(Integer, default=0, nullable=False)
    failures = Column(JSON, default=list, nullable=False)
    error = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    member = relationship("MusicMember")

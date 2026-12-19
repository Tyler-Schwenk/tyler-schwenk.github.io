"""
The music library's files: checking and reading an audio file, putting it in the library,
and telling whether we've got a song already.

Files live in MUSIC_DIR/songs/<artist>/<title>.<ext> and cover art in MUSIC_DIR/art. Wav,
aiff and alac get turned into flac (lossless, and browsers and rekordbox both play it).
"""

import hashlib
import json
import logging
import re
import shutil
import subprocess
import threading
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import mutagen
from app.config import settings
from app.models import MusicMember, MusicSong, MusicTag
from mutagen.id3 import ID3, ID3NoHeaderError
from sqlalchemy import func
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

FFMPEG_TIMEOUT_S = 300
ART_WIDTH_PX = 600
MAX_FILENAME_LENGTH = 100
MAX_TEXT_LENGTH = 300
MAX_GENRES_PER_SONG = 3
MAX_GENRE_LENGTH = 40
UNKNOWN_ARTIST = "Unknown artist"
MEDIA_TYPES = {
    ".mp3": "audio/mpeg",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
}
# what each codec gets kept as. anything else lossless becomes flac
CODEC_EXTENSIONS = {"mp3": ".mp3", "flac": ".flac", "aac": ".m4a", "vorbis": ".ogg", "opus": ".opus"}
SPOTIFY_TRACK_PATTERN = re.compile(r"open\.spotify\.com/track/(\w{22})")
# words that don't make it a different recording
NEUTRAL_WORDS = {"original", "mix", "version", "remaster", "remastered", "feat", "ft", "featuring", "with"}

OnDuplicate = Literal["refuse", "replace", "keep"]

# two copies of a song arriving at once would otherwise both look new
_add_lock = threading.Lock()


class BadAudioError(Exception):
    """not an audio file we can use. the message is fit to show."""


class DuplicateSongError(Exception):
    """the library's already got it."""

    def __init__(self, song: MusicSong) -> None:
        super().__init__(f"already have {song.artist} - {song.title}")
        self.song = song


@dataclass
class FileInfo:
    title: str
    artist: str
    album: str | None
    genres: list[str]
    spotify_id: str | None
    duration_s: float


def songs_dir() -> Path:
    return Path(settings.MUSIC_DIR) / "songs"


def art_path(song_id: int) -> Path:
    return Path(settings.MUSIC_DIR) / "art" / f"{song_id}.jpg"


def incoming_dir() -> Path:
    """where files wait before they're in the library. same disk, so moving them in is instant."""
    path = Path(settings.MUSIC_DIR) / "incoming"
    path.mkdir(parents=True, exist_ok=True)
    return path


def words(text: str) -> set[str]:
    """lowercase words in any alphabet, without accents or apostrophes."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    plain = "".join(c for c in decomposed if not unicodedata.combining(c))
    return set(re.findall(r"[^\W_]+", re.sub(r"['’]", "", plain)))


def is_same_song(title_a: str, artist_a: str, title_b: str, artist_b: str) -> bool:
    """same recording by the look of it: "Passion (Original Mix)" is "Passion", "Passion - Naked Mix" isn't."""
    artists_a, artists_b = words(artist_a), words(artist_b)
    if not artists_a & artists_b:
        return False
    credits = NEUTRAL_WORDS | artists_a | artists_b
    core_a, core_b = words(title_a) - credits, words(title_b) - credits
    if not core_a or not core_b:
        return words(title_a) == words(title_b)
    return core_a == core_b


def find_song(db: Session, title: str, artist: str, spotify_id: str | None = None) -> MusicSong | None:
    if spotify_id:
        exact = db.query(MusicSong).filter(MusicSong.spotify_id == spotify_id).first()
        if exact:
            return exact
    for song in db.query(MusicSong):
        if is_same_song(title, artist, song.title, song.artist):
            return song
    return None


def _probe(path: Path) -> tuple[str, float]:
    """the audio codec and length in seconds."""
    command = [
        "ffprobe", "-v", "error", "-select_streams", "a:0",
        "-show_entries", "stream=codec_name:format=duration", "-of", "json", str(path),
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=FFMPEG_TIMEOUT_S, check=False)
    try:
        data = json.loads(result.stdout)
        return data["streams"][0]["codec_name"], float(data["format"]["duration"])
    except (json.JSONDecodeError, KeyError, IndexError, ValueError):
        logger.warning("music: ffprobe couldn't read %s: %s", path.name, result.stderr.strip())
        raise BadAudioError("that isn't an audio file we can read -- try mp3, flac, m4a, wav or aiff") from None


def _to_flac(path: Path) -> Path:
    flac_path = path.with_name(f"{path.stem}.converted.flac")
    command = [
        "ffmpeg", "-v", "error", "-y", "-i", str(path), "-map", "0:a:0", "-map", "0:v?",
        "-c:a", "flac", "-c:v", "copy", "-disposition:v", "attached_pic", str(flac_path),
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=FFMPEG_TIMEOUT_S, check=False)
    if result.returncode != 0:
        logger.error("music: couldn't convert %s to flac: %s", path.name, result.stderr.strip())
        flac_path.unlink(missing_ok=True)
        raise BadAudioError("couldn't convert that file to flac -- try it as an mp3 or flac")
    path.unlink()
    return flac_path


def _spotify_id(path: Path) -> str | None:
    """spotdl leaves the spotify link in the mp3s it makes."""
    try:
        link = ID3(path).get("WOAS")
    except (ID3NoHeaderError, mutagen.MutagenError):
        return None
    match = SPOTIFY_TRACK_PATTERN.search(link.url) if link else None
    return match[1] if match else None


def read_info(path: Path, filename: str, duration_s: float) -> FileInfo:
    """a file's tags, filling in a missing title or artist from a name like "01 - Artist - Title.mp3"."""
    tags = mutagen.File(path, easy=True) or {}

    def tag(name: str) -> str:
        return ", ".join(tags.get(name) or []).replace("\x00", "").strip()[:MAX_TEXT_LENGTH]

    spotify_id = _spotify_id(path) if path.suffix == ".mp3" else None
    artist = tag("artist")
    if spotify_id:
        # spotdl joins artists with a slash
        artist = artist.replace("/", ", ")
    stem = re.sub(r"^\d{1,3}(?:_|\. | - )", "", Path(filename).stem)
    name_artist, dash, name_title = stem.partition(" - ")
    genres = [genre.strip().lower() for genre in re.split(r"[;,/]", tag("genre"))]
    return FileInfo(
        title=tag("title") or (name_title if dash else stem).strip()[:MAX_TEXT_LENGTH] or "Untitled",
        artist=artist or (name_artist.strip()[:MAX_TEXT_LENGTH] if dash else "") or UNKNOWN_ARTIST,
        album=tag("album") or None,
        genres=[genre for genre in genres if 0 < len(genre) <= MAX_GENRE_LENGTH][:MAX_GENRES_PER_SONG],
        spotify_id=spotify_id,
        duration_s=duration_s,
    )


def write_names(song: MusicSong) -> None:
    """puts the song's title, artist and album in its file's tags, for rekordbox and other players."""
    audio = mutagen.File(songs_dir() / song.file_path, easy=True)
    if audio is None:
        return
    if audio.tags is None:
        audio.add_tags()
    audio["title"], audio["artist"] = song.title, song.artist
    if song.album:
        audio["album"] = song.album
    elif "album" in audio:
        del audio["album"]
    audio.save()


def _safe_name(text: str) -> str:
    """a file or folder name that works on linux, windows and a usb stick."""
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", text)[:MAX_FILENAME_LENGTH].strip(" .") or "_"


def _free_path(artist: str, title: str, extension: str) -> Path:
    folder = songs_dir() / _safe_name(artist)
    name = _safe_name(title)
    path, copy = folder / f"{name}{extension}", 2
    while path.exists():
        path, copy = folder / f"{name} ({copy}){extension}", copy + 1
    return path


def _save_art(song: MusicSong, source: Path) -> None:
    """pulls the cover out of the file, if it has one."""
    destination = art_path(song.id)
    destination.parent.mkdir(parents=True, exist_ok=True)
    command = [
        "ffmpeg", "-v", "error", "-y", "-i", str(source), "-map", "0:v:0", "-frames:v", "1",
        "-vf", f"scale='min({ART_WIDTH_PX},iw)':-2", str(destination),
    ]
    result = subprocess.run(command, capture_output=True, timeout=FFMPEG_TIMEOUT_S, check=False)
    if result.returncode == 0:
        song.art_version = (song.art_version or 0) + 1


def _genre_tags(db: Session, genres: list[str]) -> list[MusicTag]:
    tags = []
    for name in dict.fromkeys(genres):
        tag = db.query(MusicTag).filter(MusicTag.kind == "genre", func.lower(MusicTag.name) == name).first()
        tags.append(tag or MusicTag(kind="genre", name=name))
    return tags


def _sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def add_file(
    db: Session,
    path: Path,
    filename: str,
    member: MusicMember,
    source: str,
    names: tuple[str, str] | None = None,
    spotify_id: str | None = None,
    on_duplicate: OnDuplicate = "refuse",
) -> MusicSong:
    """
    Moves an audio file into the library and commits it. The file at path is used up.

    Args:
        path: The file, in incoming_dir().
        filename: What it was called, for when it has no tags.
        source: "youtube" or "upload".
        names: (title, artist) to use over the file's own tags.
        spotify_id: The spotify track it was downloaded for.
        on_duplicate: When we've already got the song: refuse it, replace the old file
            with this one (its tags and playlists stay), or keep both.

    Raises:
        BadAudioError: It isn't audio we can use.
        DuplicateSongError: We've already got it and on_duplicate is "refuse", or it's
            the exact same file.
    """
    codec, duration_s = _probe(path)
    if codec not in CODEC_EXTENSIONS:
        path = _to_flac(path)
        codec = "flac"
    info = read_info(path, filename, duration_s)
    if names:
        info.title, info.artist = (name[:MAX_TEXT_LENGTH] for name in names)
    spotify_id = spotify_id or info.spotify_id
    digest = _sha256(path)

    with _add_lock:
        same_file = db.query(MusicSong).filter(MusicSong.sha256 == digest).first()
        if same_file:
            raise DuplicateSongError(same_file)
        existing = find_song(db, info.title, info.artist, spotify_id) if on_duplicate != "keep" else None
        if existing and on_duplicate == "refuse":
            raise DuplicateSongError(existing)

        old_path = songs_dir() / existing.file_path if existing else None
        song = existing or MusicSong(
            title=info.title, artist=info.artist, album=info.album, spotify_id=spotify_id,
            added_by_id=member.id, tags=_genre_tags(db, info.genres),
        )
        destination = _free_path(song.artist, song.title, CODEC_EXTENSIONS[codec])
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(path, destination)
        song.file_path = destination.relative_to(songs_dir()).as_posix()
        song.size_bytes = destination.stat().st_size
        song.sha256, song.duration_s, song.source = digest, duration_s, source
        db.add(song)
        db.flush()
        _save_art(song, destination)
        db.commit()

    if old_path:
        old_path.unlink(missing_ok=True)
    logger.info("music: %s %s", "replaced the file of" if existing else "added", song.file_path)
    return song


def delete_files(song_id: int, file_path: str) -> None:
    (songs_dir() / file_path).unlink(missing_ok=True)
    art_path(song_id).unlink(missing_ok=True)

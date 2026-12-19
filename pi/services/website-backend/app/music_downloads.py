"""
Getting songs into the music library from spotify links.

Someone pastes a playlist, album or song link (routers/music_downloads.py) and it waits
in music_downloads. The worker here takes them one at a time: gets the song list from
spotify's public pages, skips what the library's already got, and has spotDL find and
download the rest, one by one. A playlist link also makes a playlist of the same name.
"""

import asyncio
import json
import logging
import re
import shutil
import subprocess
import tempfile
import threading
from dataclasses import dataclass
from pathlib import Path

import httpx
from app.config import settings
from app.database import SessionLocal
from app.models import MusicDownload, MusicMember, MusicPlaylist, MusicPlaylistSong
from app.music_files import BadAudioError, DuplicateSongError, add_file, find_song, incoming_dir
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

SPOTIFY_LINK_PATTERN = re.compile(r"open\.spotify\.com/(?:intl-[\w-]+/)?(playlist|album|track)/([A-Za-z0-9]{22})")
EMBED_URL = "https://open.spotify.com/embed"
EMBED_DATA_PATTERN = re.compile(r'__NEXT_DATA__"[^>]*>(.*?)</script>', re.DOTALL)
# the embed page stops here, so a list this long might have more
EMBED_MAX_SONGS = 100
PLAYLIST_ITEMS_SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "spotify_playlist_items.py"

FETCH_TIMEOUT_S = 20
LIST_TIMEOUT_S = 180
SONG_TIMEOUT_S = 300
POLL_INTERVAL_S = 3
# this many failures running means spotDL or youtube is broken, not the songs
MAX_FAILURES_IN_A_ROW = 5
MAX_REASON_LENGTH = 200


class DownloadError(Exception):
    """the whole download can't go on. the message is fit to show."""


@dataclass
class WantedSong:
    spotify_id: str
    title: str
    artist: str


def parse_spotify_link(url: str) -> tuple[str, str] | None:
    """what a spotify link is to ("playlist", "album" or "track") and its id."""
    match = SPOTIFY_LINK_PATTERN.search(url)
    return (match[1], match[2]) if match else None


def _embed_songs(entity: dict) -> list[WantedSong]:
    if "trackList" not in entity:
        artist = ", ".join(artist["name"] for artist in entity["artists"])
        return [WantedSong(entity["id"], entity["name"], artist)]
    return [
        WantedSong(track["uri"].split(":")[-1], track["title"], track["subtitle"].replace("\xa0", " "))
        for track in entity["trackList"]
        if track["uri"].startswith("spotify:track:")
    ]


def _long_playlist_songs(playlist_id: str) -> list[WantedSong]:
    command = [f"{settings.SPOTDL_BIN_DIR}/python", str(PLAYLIST_ITEMS_SCRIPT), playlist_id]
    result = subprocess.run(command, capture_output=True, text=True, timeout=LIST_TIMEOUT_S, check=False)
    if result.returncode != 0:
        logger.error("music: couldn't list playlist %s: %s", playlist_id, result.stderr.strip())
        raise DownloadError("couldn't get the whole song list off spotify -- try again in a bit, or update spotDL")
    return [WantedSong(**song) for song in json.loads(result.stdout.strip().splitlines()[-1])]


def fetch_spotify_list(kind: str, spotify_id: str) -> tuple[str, list[WantedSong]]:
    """a public playlist, album or song's name, and its songs. no spotify login needed."""
    try:
        response = httpx.get(
            f"{EMBED_URL}/{kind}/{spotify_id}",
            headers={"User-Agent": "Mozilla/5.0"}, timeout=FETCH_TIMEOUT_S, follow_redirects=True,
        )
        match = EMBED_DATA_PATTERN.search(response.text)
        entity = json.loads(match[1])["props"]["pageProps"]["state"]["data"]["entity"] if match else None
    except httpx.HTTPError as err:
        raise DownloadError(f"couldn't reach spotify ({type(err).__name__}) -- try again in a bit") from err
    except KeyError:
        entity = None
    if entity is None:
        raise DownloadError(f"spotify won't show that {kind} -- check the link's right and it's public")
    songs = _embed_songs(entity)
    if kind == "playlist" and len(songs) >= EMBED_MAX_SONGS:
        songs = _long_playlist_songs(spotify_id)
    return entity["name"], songs


def _failure_reason(output: str) -> str:
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    errors = [line for line in lines if "error" in line.lower()]
    return (errors or lines or ["spotDL didn't say why"])[-1][:MAX_REASON_LENGTH]


class DownloadWorker:
    """works through the queue, one song at a time so the pi and youtube both stay happy."""

    def __init__(self) -> None:
        self._stopping = threading.Event()
        self._process: subprocess.Popen | None = None

    async def run(self) -> None:
        """Runs until cancelled. A download that was going when the backend stopped starts over, skipping what it got."""
        self._stopping.clear()
        try:
            await asyncio.to_thread(self._requeue_interrupted)
            while True:
                if not await asyncio.to_thread(self.run_next):
                    await asyncio.sleep(POLL_INTERVAL_S)
        finally:
            self._stopping.set()
            if self._process:
                self._process.kill()

    def _requeue_interrupted(self) -> None:
        with SessionLocal() as db:
            db.query(MusicDownload).filter(MusicDownload.status == "running").update({"status": "queued"})
            db.commit()
        shutil.rmtree(incoming_dir(), ignore_errors=True)

    def run_next(self) -> bool:
        """does the oldest waiting download. False when there isn't one."""
        with SessionLocal() as db:
            job = db.query(MusicDownload).filter(MusicDownload.status == "queued").order_by(MusicDownload.id).first()
            if job is None:
                return False
            job.status = "running"
            job.total, job.added, job.already_had, job.failures, job.error = 0, 0, 0, [], None
            db.commit()
            try:
                self._run(db, job)
            except DownloadError as err:
                logger.warning("music: download %s stopped: %s", job.url, err)
                self._fail(db, job.id, str(err))
            except Exception:
                logger.exception("music: download %s broke", job.url)
                self._fail(db, job.id, "something broke on the pi -- its logs say what")
            return True

    def _fail(self, db: Session, job_id: int, error: str) -> None:
        db.rollback()
        job = db.get(MusicDownload, job_id)
        job.status, job.error = "failed", error
        db.commit()

    def _run(self, db: Session, job: MusicDownload) -> None:
        kind, spotify_id = parse_spotify_link(job.url)
        name, songs = fetch_spotify_list(kind, spotify_id)
        job.name, job.total = name[:200], len(songs)
        playlist = self._playlist(db, job, spotify_id) if kind == "playlist" else None
        db.commit()

        failures_in_a_row = 0
        for wanted in songs:
            # picks up a cancel from the site, and closes the read so the long download holds no lock
            db.refresh(job)
            cancelled = job.status != "running"
            db.commit()
            if cancelled or self._stopping.is_set():
                return
            failed = self._get_song(db, job, wanted, playlist)
            failures_in_a_row = failures_in_a_row + 1 if failed else 0
            if failures_in_a_row >= MAX_FAILURES_IN_A_ROW:
                raise DownloadError(
                    f"{MAX_FAILURES_IN_A_ROW} songs in a row failed, so spotDL probably needs an update "
                    "(pi/docs/services/music-library.md). paste the link again after that"
                )
        db.refresh(job)
        if job.status == "running":
            job.status = "done"
        db.commit()

    def _playlist(self, db: Session, job: MusicDownload, spotify_id: str) -> MusicPlaylist:
        """the member's playlist for this spotify one, made the first time."""
        playlist = (
            db.query(MusicPlaylist)
            .filter(MusicPlaylist.owner_id == job.member_id, MusicPlaylist.spotify_id == spotify_id)
            .first()
        )
        if playlist is None:
            playlist = MusicPlaylist(owner_id=job.member_id, name=job.name[:100], spotify_id=spotify_id)
            db.add(playlist)
        return playlist

    def _get_song(self, db: Session, job: MusicDownload, wanted: WantedSong, playlist: MusicPlaylist | None) -> bool:
        """finds or downloads one song and puts it on the playlist. True if it failed."""
        song = find_song(db, wanted.title, wanted.artist, wanted.spotify_id)
        if song:
            job.already_had += 1
        else:
            member = db.get(MusicMember, job.member_id)
            db.commit()
            try:
                song = self._download(db, wanted, member)
                job.added += 1
            except DuplicateSongError as err:
                song = err.song
                job.already_had += 1
            except (DownloadError, BadAudioError) as err:
                if self._stopping.is_set():
                    return True
                logger.warning("music: couldn't get %s - %s: %s", wanted.artist, wanted.title, err)
                # a new list, since sqlalchemy doesn't notice a json column changing in place
                job.failures = [*job.failures, {"title": wanted.title, "artist": wanted.artist, "reason": str(err)}]
                db.commit()
                return True
        if playlist:
            add_to_playlist(playlist, [song.id])
        db.commit()
        return False

    def _download(self, db: Session, wanted: WantedSong, member: MusicMember):
        with tempfile.TemporaryDirectory(dir=incoming_dir()) as folder:
            output = self._run_spotdl(wanted.spotify_id, folder)
            files = list(Path(folder).glob("*.mp3"))
            if not files:
                raise DownloadError(_failure_reason(output))
            names = (wanted.title, wanted.artist)
            return add_file(db, files[0], files[0].name, member, "youtube", names, wanted.spotify_id)

    def _run_spotdl(self, spotify_id: str, folder: str) -> str:
        """runs spotDL on one song, and gives back what it printed."""
        command = [
            f"{settings.SPOTDL_BIN_DIR}/spotdl", "download", f"https://open.spotify.com/track/{spotify_id}",
            "--output", f"{folder}/{{track-id}}.{{output-ext}}",
            "--format", "mp3", "--bitrate", "320k", "--threads", "1",
        ]
        self._process = subprocess.Popen(
            command, cwd=folder, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
        )
        try:
            return self._process.communicate(timeout=SONG_TIMEOUT_S)[0]
        except subprocess.TimeoutExpired:
            self._process.kill()
            self._process.communicate()
            raise DownloadError(f"took over {SONG_TIMEOUT_S // 60} minutes, gave up") from None
        finally:
            self._process = None


def add_to_playlist(playlist: MusicPlaylist, song_ids: list[int]) -> None:
    """puts songs on the end, skipping ones already on it. the caller commits."""
    on_it = set(playlist.song_ids)
    position = max((entry.position for entry in playlist.entries), default=-1)
    for song_id in dict.fromkeys(song_ids):
        if song_id not in on_it:
            position += 1
            playlist.entries.append(MusicPlaylistSong(song_id=song_id, position=position))


worker = DownloadWorker()

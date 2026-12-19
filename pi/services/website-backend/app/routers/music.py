"""
The opium den's music library: songs, tags, playlists and saved mixes.

Everything needs a library login (app/routers/music_members.py). Anyone in it can add and
tag songs, and tags are shared. Deleting a song takes whoever added it or the admin, and a
playlist's only its owner's to change. Audio and art take a key in the url instead
(app/music_keys.py). See pi/docs/services/music-library.md.
"""

import logging
import tempfile
from pathlib import Path

from app.database import get_db
from app.dependencies import require_admin, require_music_member
from app.file_streaming import ranged_file_response
from app.image_utils import save_upload_file
from app.models import MusicMember, MusicPlaylist, MusicPlaylistSong, MusicSong, MusicTag
from app.music_downloads import add_to_playlist
from app.music_files import (
    MEDIA_TYPES,
    BadAudioError,
    DuplicateSongError,
    OnDuplicate,
    add_file,
    art_path,
    delete_files,
    incoming_dir,
    songs_dir,
    write_names,
)
from app.music_keys import require_media_key
from app.schemas.music import (
    MusicPlaylistAdd,
    MusicPlaylistCreate,
    MusicPlaylistRead,
    MusicPlaylistUpdate,
    MusicSongRead,
    MusicSongsTag,
    MusicSongUpdate,
    MusicTagCreate,
    MusicTagRead,
)
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse, Response
from mutagen import MutagenError
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/music", tags=["Music"])

# art urls carry ?v=, which changes with the picture
ART_CACHE_CONTROL = "private, max-age=31536000, immutable"
AUDIO_CACHE_CONTROL = "private, max-age=86400"


def _song_or_404(db: Session, song_id: int) -> MusicSong:
    song = db.get(MusicSong, song_id)
    if song is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="that song's gone -- reload the library")
    return song


def _own_playlist(db: Session, playlist_id: int, member: MusicMember) -> MusicPlaylist:
    playlist = db.get(MusicPlaylist, playlist_id)
    if playlist is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="that playlist's gone -- reload the library")
    if playlist.owner_id != member.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"that's {playlist.owner.name}'s playlist -- make your own copy to change it")
    return playlist


def _existing_song_ids(db: Session, song_ids: list[int]) -> list[int]:
    """the ids that are real songs, in the order asked for, once each."""
    real = {song_id for (song_id,) in db.query(MusicSong.id)}
    return [song_id for song_id in dict.fromkeys(song_ids) if song_id in real]


@router.get("/songs", response_model=list[MusicSongRead])
def list_songs(_: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)) -> list[MusicSong]:
    """The whole library, newest first. The site searches and filters it itself, so mixes change as you tap."""
    return db.query(MusicSong).options(selectinload(MusicSong.tags)).order_by(MusicSong.id.desc()).all()


@router.post("/songs", response_model=MusicSongRead, status_code=status.HTTP_201_CREATED)
def upload_song(
    file: UploadFile = File(...),
    on_duplicate: OnDuplicate = Form("refuse"),
    member: MusicMember = Depends(require_music_member),
    db: Session = Depends(get_db),
) -> MusicSong:
    """Adds one song from a file. 409 when we've already got it, unless told to replace or keep both."""
    filename = file.filename or "song"
    with tempfile.TemporaryDirectory(dir=incoming_dir()) as folder:
        path = Path(folder) / f"upload{Path(filename).suffix.lower()}"
        save_upload_file(file, path)
        try:
            return add_file(db, path, filename, member, "upload", on_duplicate=on_duplicate)
        except BadAudioError as err:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err)) from err
        except DuplicateSongError as err:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(err)) from err


@router.patch("/songs", response_model=list[MusicSongRead])
def tag_songs(
    change: MusicSongsTag, _: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)
) -> list[MusicSong]:
    """Tags one song or many, and gives them back."""
    wanted = set(change.song_ids)
    songs = [song for song in db.query(MusicSong).options(selectinload(MusicSong.tags)) if song.id in wanted]
    added_tags = db.query(MusicTag).filter(MusicTag.id.in_(change.add_tag_ids)).all()
    fields = change.model_dump(include={"energy", "vocals", "sound"}, exclude_unset=True)
    for song in songs:
        for field, value in fields.items():
            setattr(song, field, value)
        kept = [tag for tag in song.tags if tag.id not in change.remove_tag_ids]
        song.tags = kept + [tag for tag in added_tags if tag not in kept]
    db.commit()
    return songs


@router.patch("/songs/{song_id}", response_model=MusicSongRead)
def rename_song(
    song_id: int, update: MusicSongUpdate, _: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)
) -> MusicSong:
    """Changes a song's title, artist or album, in its file too."""
    song = _song_or_404(db, song_id)
    if update.title is not None:
        song.title = update.title
    if update.artist is not None:
        song.artist = update.artist
    if "album" in update.model_fields_set:
        song.album = update.album or None
    try:
        write_names(song)
    except (MutagenError, OSError):
        # the library's right either way, so only other players see the old name
        logger.exception("music: couldn't write the new names into %s", song.file_path)
    db.commit()
    return song


@router.delete("/songs/{song_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_song(song_id: int, member: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)) -> None:
    """Deletes a song, its file, and its place on every playlist."""
    song = _song_or_404(db, song_id)
    if not member.is_admin and song.added_by_id != member.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"{song.added_by.name} added that one -- ask them or Tyler to delete it")
    file_path = song.file_path
    db.query(MusicPlaylistSong).filter(MusicPlaylistSong.song_id == song_id).delete()
    db.delete(song)
    db.commit()
    delete_files(song_id, file_path)
    logger.info("music: %s deleted %s", member.username, file_path)


@router.get("/songs/{song_id}/audio", dependencies=[Depends(require_media_key)])
def song_audio(song_id: int, request: Request, download: bool = False, db: Session = Depends(get_db)) -> Response:
    """The song's file, with seeking. ?download=true saves it instead."""
    song = _song_or_404(db, song_id)
    path = songs_dir() / song.file_path
    if not path.is_file():
        logger.error("music: %s is in the library but not on disk", song.file_path)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="that song's file is missing -- restore it from a backup, or upload it again")
    media_type = MEDIA_TYPES[path.suffix]
    if download:
        return FileResponse(path, media_type=media_type, filename=f"{song.artist} - {song.title}{path.suffix}")
    response = ranged_file_response(path, media_type, request.headers.get("range"))
    response.headers["Cache-Control"] = AUDIO_CACHE_CONTROL
    return response


@router.get("/songs/{song_id}/art", dependencies=[Depends(require_media_key)])
def song_art(song_id: int) -> FileResponse:
    path = art_path(song_id)
    if not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="that song has no cover")
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": ART_CACHE_CONTROL})


@router.get("/tags", response_model=list[MusicTagRead])
def list_tags(_: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)) -> list[MusicTag]:
    return db.query(MusicTag).order_by(MusicTag.kind, func.lower(MusicTag.name)).all()


@router.post("/tags", response_model=MusicTagRead, status_code=status.HTTP_201_CREATED)
def add_tag(new: MusicTagCreate, _: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)) -> MusicTag:
    """Makes a tag, or gives back the one that's already called that."""
    name = new.name.lower()
    tag = db.query(MusicTag).filter(MusicTag.kind == new.kind, MusicTag.name == name).first()
    if tag is None:
        tag = MusicTag(kind=new.kind, name=name)
        db.add(tag)
        db.commit()
    return tag


@router.delete("/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_tag(tag_id: int, db: Session = Depends(get_db)) -> None:
    """Deletes a tag, off every song and saved mix."""
    tag = db.get(MusicTag, tag_id)
    if tag is None:
        return
    for song in db.query(MusicSong).filter(MusicSong.tags.any(MusicTag.id == tag_id)):
        song.tags.remove(tag)
    for mix in db.query(MusicPlaylist).filter(MusicPlaylist.rules.isnot(None)):
        mix.rules = {**mix.rules, "tag_ids": [other for other in mix.rules["tag_ids"] if other != tag_id]}
    db.delete(tag)
    db.commit()


@router.get("/playlists", response_model=list[MusicPlaylistRead])
def list_playlists(_: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)) -> list[MusicPlaylist]:
    """Everyone's playlists and saved mixes."""
    return db.query(MusicPlaylist).options(selectinload(MusicPlaylist.entries)).order_by(func.lower(MusicPlaylist.name)).all()


@router.post("/playlists", response_model=MusicPlaylistRead, status_code=status.HTTP_201_CREATED)
def add_playlist(
    new: MusicPlaylistCreate, member: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)
) -> MusicPlaylist:
    playlist = MusicPlaylist(owner_id=member.id, name=new.name, rules=new.rules.model_dump() if new.rules else None)
    db.add(playlist)
    add_to_playlist(playlist, _existing_song_ids(db, new.song_ids))
    db.commit()
    return playlist


@router.patch("/playlists/{playlist_id}", response_model=MusicPlaylistRead)
def update_playlist(
    playlist_id: int,
    update: MusicPlaylistUpdate,
    member: MusicMember = Depends(require_music_member),
    db: Session = Depends(get_db),
) -> MusicPlaylist:
    """Renames a playlist, sets its songs and their order, or changes a mix's rules."""
    playlist = _own_playlist(db, playlist_id, member)
    if update.name is not None:
        playlist.name = update.name
    if update.rules is not None:
        playlist.rules = update.rules.model_dump()
    if update.song_ids is not None:
        song_ids = _existing_song_ids(db, update.song_ids)
        position_of = {song_id: position for position, song_id in enumerate(song_ids)}
        playlist.entries = [entry for entry in playlist.entries if entry.song_id in position_of]
        add_to_playlist(playlist, song_ids)
        for entry in playlist.entries:
            entry.position = position_of[entry.song_id]
    db.commit()
    db.refresh(playlist)
    return playlist


@router.post("/playlists/{playlist_id}/songs", response_model=MusicPlaylistRead)
def add_playlist_songs(
    playlist_id: int,
    change: MusicPlaylistAdd,
    member: MusicMember = Depends(require_music_member),
    db: Session = Depends(get_db),
) -> MusicPlaylist:
    """Puts songs on the end of a playlist."""
    playlist = _own_playlist(db, playlist_id, member)
    add_to_playlist(playlist, _existing_song_ids(db, change.song_ids))
    db.commit()
    return playlist


@router.delete("/playlists/{playlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_playlist(playlist_id: int, member: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)) -> None:
    """Deletes a playlist or mix. Its songs stay in the library."""
    db.delete(_own_playlist(db, playlist_id, member))
    db.commit()

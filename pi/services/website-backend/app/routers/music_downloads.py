"""Asking for spotify links to be downloaded into the music library, and seeing how it's going."""

from app.database import get_db
from app.dependencies import require_music_member
from app.models import MusicDownload, MusicMember
from app.music_downloads import parse_spotify_link
from app.schemas.music import MusicDownloadCreate, MusicDownloadRead
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/music/downloads", tags=["Music"])

MAX_LISTED = 30
UNFINISHED = ("queued", "running")


@router.get("", response_model=list[MusicDownloadRead])
def list_downloads(_: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)) -> list[MusicDownload]:
    return db.query(MusicDownload).order_by(MusicDownload.id.desc()).limit(MAX_LISTED).all()


@router.post("", response_model=MusicDownloadRead, status_code=status.HTTP_201_CREATED)
def add_download(
    new: MusicDownloadCreate, member: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)
) -> MusicDownload:
    """Queues a playlist, album or song link. One that's been done before only gets what's missing."""
    link = parse_spotify_link(new.url)
    if link is None:
        raise HTTPException(
            status_code=422,
            detail="that isn't a spotify playlist, album or song link -- copy it from Share in spotify. anything else, upload the file",
        )
    url = f"https://open.spotify.com/{link[0]}/{link[1]}"
    waiting = (
        db.query(MusicDownload)
        .filter(MusicDownload.url == url, MusicDownload.member_id == member.id, MusicDownload.status.in_(UNFINISHED))
        .first()
    )
    if waiting:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="that one's already on its way")
    download = MusicDownload(member_id=member.id, url=url, status="queued", failures=[])
    db.add(download)
    db.commit()
    return download


@router.delete("/{download_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_download(
    download_id: int, member: MusicMember = Depends(require_music_member), db: Session = Depends(get_db)
) -> None:
    """Cancels one that's waiting or going (after the song it's on), or clears a finished one off the list."""
    download = db.get(MusicDownload, download_id)
    if download is None:
        return
    if not member.is_admin and download.member_id != member.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="that's someone else's download")
    if download.status in UNFINISHED:
        download.status = "cancelled"
    else:
        db.delete(download)
    db.commit()

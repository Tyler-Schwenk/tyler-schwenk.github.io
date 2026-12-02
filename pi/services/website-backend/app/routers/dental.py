"""
Dental records router -- Tyler's dental records, for him and for dentists he shares them with.

Nothing here is public. Two ways in:

- admin (JWT): everything, including making and revoking share links
- share link (X-Dental-Share header, the token from the link): reading the records, the
  files and the zip, until the link expires or is revoked. Records marked private
  (registration, insurance, billing) are left out everywhere, as if they didn't exist

The records themselves are files plus records.json on the SSD (app/dental_records.py).
See pi/docs/services/dental-records.md and website/docs/DENTAL.md.
"""

import hashlib
import logging
import secrets
from datetime import timedelta
from pathlib import Path

from app.database import get_db
from app.dental_records import (
    DentalRecordsUnavailable,
    build_zip,
    load_manifest,
    media_type,
    record_path,
)
from app.dependencies import is_admin, require_admin
from app.kiln_firings import utc_now_naive
from app.models import DentalShareLink
from app.rate_limit import limiter
from app.schemas import (
    DentalManifest,
    DentalRecordsRead,
    DentalShareCreate,
    DentalShareCreated,
    DentalShareRead,
    DentalViewer,
)
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dental", tags=["Dental records"])

# a page load reads the manifest, then whatever files get opened. this is plenty for a
# person and still slows anyone trying tokens
DENTAL_READ_RATE_LIMIT = "120/minute"
# 32 bytes is 43 url-safe characters, far past guessing
SHARE_TOKEN_BYTES = 32
# medical records: never kept by the browser or anything in between
PRIVATE_CACHE_CONTROL = "private, no-store"
ZIP_DOWNLOAD_NAME = "dental-records.zip"
# how often a link's last_used_at is bumped. stops every file fetch from writing to the db
LAST_USED_RESOLUTION = timedelta(minutes=5)


def hash_share_token(token: str) -> str:
    """
    What's stored for a share token.

    Args:
        token: The raw token from the link.

    Returns:
        str: Its sha256, hex.
    """
    return hashlib.sha256(token.encode()).hexdigest()


def _find_share_link(db: Session, token: str) -> DentalShareLink | None:
    """
    Looks up the live share link a token belongs to, and notes that it was used.

    Args:
        db: Database session.
        token: The raw token.

    Returns:
        DentalShareLink | None: The link, or None if it's unknown, revoked or expired.
    """
    link = db.query(DentalShareLink).filter(DentalShareLink.token_hash == hash_share_token(token)).first()
    if link is None:
        return None
    now = utc_now_naive()
    if link.expires_at <= now:
        return None
    if link.last_used_at is None or now - link.last_used_at >= LAST_USED_RESOLUTION:
        link.last_used_at = now
        db.commit()
    return link


def require_dental_viewer(
    is_admin_request: bool = Depends(is_admin),
    x_dental_share: str = Header(default=""),
    db: Session = Depends(get_db),
) -> DentalViewer:
    """
    Lets the admin, or anyone with a live share link, read the records.

    Args:
        is_admin_request: Whether a valid admin token came with the request.
        x_dental_share: The X-Dental-Share header: the token from a share link.
        db: Database session, for looking the link up.

    Returns:
        DentalViewer: Who's looking.

    Raises:
        HTTPException: 401 with no admin token and no working share link.
    """
    if is_admin_request:
        return DentalViewer(kind="admin")
    if not x_dental_share:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="these records are private -- open the share link you were sent, or log in as the admin",
        )
    link = _find_share_link(db, x_dental_share)
    if link is None:
        logger.warning("dental: request with an unknown, revoked or expired share link")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="this share link has expired or been turned off -- ask Tyler for a new one",
        )
    return DentalViewer(kind="share", label=link.label, expires_at=link.expires_at)


def _manifest_or_503() -> DentalManifest:
    """
    Loads the manifest, turning a missing or broken one into a 503 that says how to fix it.

    Returns:
        DentalManifest: The manifest.

    Raises:
        HTTPException: 503 if it can't be loaded.
    """
    try:
        return load_manifest()
    except DentalRecordsUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


def _manifest_for(viewer: DentalViewer) -> DentalManifest:
    """
    The manifest as this viewer may see it: all of it for the admin, no private records for
    a share link.

    Args:
        viewer: Who's looking.

    Returns:
        DentalManifest: What they get.

    Raises:
        HTTPException: 503 if it can't be loaded.
    """
    manifest = _manifest_or_503()
    return manifest if viewer.kind == "admin" else manifest.without_private()


def _share_read(link: DentalShareLink) -> DentalShareRead:
    """
    A share link as the admin sees it.

    Args:
        link: The link.

    Returns:
        DentalShareRead: Its details, with whether it's expired.
    """
    return DentalShareRead(
        id=link.id,
        label=link.label,
        created_at=link.created_at,
        expires_at=link.expires_at,
        last_used_at=link.last_used_at,
        expired=link.expires_at <= utc_now_naive(),
    )


@router.get("", response_model=DentalRecordsRead)
@limiter.limit(DENTAL_READ_RATE_LIMIT)
def get_records(request: Request, viewer: DentalViewer = Depends(require_dental_viewer)) -> DentalRecordsRead:
    """
    The overview, providers, timeline and file list, plus who's looking. Share links don't
    get private records.

    Args:
        request: Incoming request, used by the rate limiter.
        viewer: The admin or a share link.

    Returns:
        DentalRecordsRead: The manifest and the viewer.

    Raises:
        HTTPException: 503 if the manifest is missing or broken.
    """
    manifest = _manifest_for(viewer)
    return DentalRecordsRead(**manifest.model_dump(), viewer=viewer)


@router.get("/files/{record_id}")
@limiter.limit(DENTAL_READ_RATE_LIMIT)
def get_record_file(
    request: Request,
    record_id: str,
    download: bool = False,
    viewer: DentalViewer = Depends(require_dental_viewer),
) -> FileResponse:
    """
    One record's file.

    Args:
        request: Incoming request, used by the rate limiter.
        record_id: The record's id from the manifest.
        download: Send it as an attachment (save) rather than inline (view).
        viewer: The admin or a share link.

    Returns:
        FileResponse: The file, never cached.

    Raises:
        HTTPException: 404 if there's no such record (a private one, for a share link) or
            its file is missing, 503 if the manifest is missing or broken.
    """
    record = _manifest_for(viewer).record(record_id)
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"no dental record with id {record_id}")
    path = record_path(record)
    if path is None:
        logger.error("dental: record %s lists %s but it isn't on disk", record_id, record.file)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"record {record_id}'s file isn't on the Pi -- sync the records again (pi/scripts/sync_dental.py)",
        )
    return FileResponse(
        path=str(path),
        media_type=media_type(path),
        filename=path.name,
        content_disposition_type="attachment" if download else "inline",
        headers={"Cache-Control": PRIVATE_CACHE_CONTROL},
    )


@router.get("/download")
@limiter.limit(DENTAL_READ_RATE_LIMIT)
def download_all(request: Request, viewer: DentalViewer = Depends(require_dental_viewer)) -> FileResponse:
    """
    Every record's file this viewer may see in one zip, with a README.txt summary at the
    top. Records whose file is missing are left out (and logged) rather than failing the
    download.

    Args:
        request: Incoming request, used by the rate limiter.
        viewer: The admin (everything) or a share link (no private records).

    Returns:
        FileResponse: The zip. Its temp file is deleted once it's sent.

    Raises:
        HTTPException: 503 if the manifest is missing or broken.
    """
    zip_path, _missing = build_zip(_manifest_for(viewer))
    return FileResponse(
        path=str(zip_path),
        media_type="application/zip",
        filename=ZIP_DOWNLOAD_NAME,
        headers={"Cache-Control": PRIVATE_CACHE_CONTROL},
        background=BackgroundTask(Path.unlink, zip_path, missing_ok=True),
    )


@router.get("/shares", response_model=list[DentalShareRead], dependencies=[Depends(require_admin)])
def list_shares(db: Session = Depends(get_db)) -> list[DentalShareRead]:
    """
    Every share link, newest first. Admin only.

    Args:
        db: Database session.

    Returns:
        list[DentalShareRead]: The links, without their tokens.
    """
    links = db.query(DentalShareLink).order_by(DentalShareLink.id.desc()).all()
    return [_share_read(link) for link in links]


@router.post(
    "/shares",
    response_model=DentalShareCreated,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
def create_share(body: DentalShareCreate, db: Session = Depends(get_db)) -> DentalShareCreated:
    """
    Makes a share link. Admin only. The token is in this answer and nowhere else, ever.

    Args:
        body: Who it's for and how many days it works.
        db: Database session.

    Returns:
        DentalShareCreated: The link's details and its token.
    """
    token = secrets.token_urlsafe(SHARE_TOKEN_BYTES)
    link = DentalShareLink(
        label=body.label.strip(),
        token_hash=hash_share_token(token),
        expires_at=utc_now_naive() + timedelta(days=body.expires_in_days),
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    logger.info("dental: made share link %s for %r, %s days", link.id, link.label, body.expires_in_days)
    return DentalShareCreated(**_share_read(link).model_dump(), token=token)


@router.delete("/shares/{share_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def revoke_share(share_id: int, db: Session = Depends(get_db)) -> None:
    """
    Turns a share link off for good. Admin only.

    Args:
        share_id: The link's id.
        db: Database session.

    Raises:
        HTTPException: 404 if there's no such link.
    """
    link = db.get(DentalShareLink, share_id)
    if link is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"no dental share link with id {share_id}")
    db.delete(link)
    db.commit()
    logger.info("dental: revoked share link %s (%r)", share_id, link.label)

"""
Gallery router for photo management.

Provides endpoints for creating galleries and uploading/managing photos.

Private galleries (is_public false) only show up for the admin: listing them, reading them
by id or slug, and reading their photos' metadata all answer as if they don't exist
otherwise. Photo files are still served by id to anyone, since <img> tags can't send the
admin token.
"""

import logging
import uuid
from pathlib import Path

from app.config import settings
from app.database import get_db
from app.dependencies import is_admin, require_admin
from app.image_utils import create_thumbnail, decode_and_normalize_image, fix_legacy_orientation
from app.models import Gallery, GalleryPhoto
from app.schemas import (
    GalleryCreate,
    GalleryPhotoRead,
    GalleryPhotoUpdate,
    GalleryRead,
    GalleryUpdate,
    GalleryWithPhotos,
)
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/galleries", tags=["Galleries"])

GALLERY_NOT_FOUND = "Gallery not found"
PHOTO_NOT_FOUND = "Photo not found"


def visible_gallery(gallery: Gallery | None, admin: bool) -> Gallery:
    """
    Hands back a gallery this viewer may see, or 404s. Private ones get the same 404 as
    a missing one for anyone but the admin, so they don't show they exist.

    Args:
        gallery: The gallery looked up, or None if there wasn't one.
        admin: Whether the admin's asking.

    Returns:
        Gallery: The gallery.

    Raises:
        HTTPException: 404 if it's missing, or private and this isn't the admin.
    """
    if gallery is None or not (gallery.is_public or admin):
        raise HTTPException(status_code=404, detail=GALLERY_NOT_FOUND)
    return gallery


# Gallery endpoints
@router.get("", response_model=list[GalleryRead])
def list_galleries(
    skip: int = 0,
    limit: int = 100,
    public_only: bool = True,
    db: Session = Depends(get_db),
    admin: bool = Depends(is_admin),
):
    """
    List all galleries.

    Args:
        skip: Number of galleries to skip (pagination)
        limit: Maximum number of galleries to return
        public_only: If True, only return public galleries. Only the admin can turn
            it off; anyone else always gets just the public ones.
        db: Database session
        admin: Whether the admin's asking.

    Returns:
        List of galleries with photo counts
    """
    query = db.query(Gallery)
    if public_only or not admin:
        query = query.filter(Gallery.is_public.is_(True))
    
    galleries = query.order_by(Gallery.display_order.desc(), Gallery.id.desc()).offset(skip).limit(limit).all()
    
    # one grouped COUNT for the whole page instead of one query per gallery
    gallery_ids = [gallery.id for gallery in galleries]
    counts = dict(
        db.query(GalleryPhoto.gallery_id, func.count(GalleryPhoto.id))
        .filter(GalleryPhoto.gallery_id.in_(gallery_ids))
        .group_by(GalleryPhoto.gallery_id)
        .all()
    )

    result = []
    for gallery in galleries:
        gallery_dict = GalleryRead.model_validate(gallery).model_dump()
        gallery_dict["photo_count"] = counts.get(gallery.id, 0)
        result.append(GalleryRead(**gallery_dict))

    return result


@router.get("/{gallery_id}", response_model=GalleryWithPhotos)
def get_gallery(gallery_id: int, db: Session = Depends(get_db), admin: bool = Depends(is_admin)):
    """
    Get a specific gallery with all its photos.

    Args:
        gallery_id: Gallery ID
        db: Database session
        admin: Whether the admin's asking.

    Returns:
        Gallery with all photos

    Raises:
        HTTPException: 404 if it's missing, or private and this isn't the admin.
    """
    gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    return visible_gallery(gallery, admin)


@router.get("/slug/{slug}", response_model=GalleryWithPhotos)
def get_gallery_by_slug(slug: str, db: Session = Depends(get_db), admin: bool = Depends(is_admin)):
    """
    Get a gallery by its URL slug.

    Args:
        slug: Gallery slug
        db: Database session
        admin: Whether the admin's asking.

    Returns:
        Gallery with all photos

    Raises:
        HTTPException: 404 if it's missing, or private and this isn't the admin.
    """
    gallery = db.query(Gallery).filter(Gallery.slug == slug).first()
    return visible_gallery(gallery, admin)


@router.post("", response_model=GalleryRead, status_code=status.HTTP_201_CREATED)
def create_gallery(
    gallery: GalleryCreate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin),
):
    """
    Create a new gallery.
    
    Args:
        gallery: Gallery data
        db: Database session
        
    Returns:
        Created gallery
    """
    # Check if slug already exists
    existing = db.query(Gallery).filter(Gallery.slug == gallery.slug).first()
    if existing:
        raise HTTPException(status_code=400, detail="Gallery with this slug already exists")

    # new galleries go to the front by getting the highest display_order
    max_order = db.query(func.max(Gallery.display_order)).scalar() or 0
    db_gallery = Gallery(**gallery.model_dump(), display_order=max_order + 10)
    db.add(db_gallery)
    db.commit()
    db.refresh(db_gallery)
    
    return db_gallery


@router.patch("/{gallery_id}", response_model=GalleryRead)
def update_gallery(
    gallery_id: int,
    gallery_update: GalleryUpdate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin),
):
    """
    Update a gallery.
    
    Args:
        gallery_id: Gallery ID
        gallery_update: Fields to update
        db: Database session
        
    Returns:
        Updated gallery
    """
    db_gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    if not db_gallery:
        raise HTTPException(status_code=404, detail="Gallery not found")
    
    # Check slug uniqueness if being updated
    if gallery_update.slug and gallery_update.slug != db_gallery.slug:
        existing = db.query(Gallery).filter(Gallery.slug == gallery_update.slug).first()
        if existing:
            raise HTTPException(status_code=400, detail="Gallery with this slug already exists")
    
    update_data = gallery_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_gallery, field, value)
    
    db.commit()
    db.refresh(db_gallery)
    
    return db_gallery


@router.delete("/{gallery_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_gallery(
    gallery_id: int,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin),
):
    """
    Delete a gallery and all its photos.
    
    Args:
        gallery_id: Gallery ID
        db: Database session
    """
    db_gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    if not db_gallery:
        raise HTTPException(status_code=404, detail="Gallery not found")
    
    # Delete photo files from disk
    for photo in db_gallery.photos:
        photo_path = Path(settings.PHOTOS_DIR) / photo.file_path
        if photo_path.exists():
            photo_path.unlink()
        if photo.thumbnail_path:
            thumb_path = Path(settings.PHOTOS_DIR) / photo.thumbnail_path
            if thumb_path.exists():
                thumb_path.unlink()
    
    db.delete(db_gallery)
    db.commit()


# Photo endpoints
def _store_photo(
    db: Session,
    gallery_id: int,
    file_content: bytes,
    filename: str | None,
    title: str | None,
    description: str | None,
    display_order: int,
) -> GalleryPhotoRead:
    """
    Validates, saves and records one uploaded photo. All the blocking work (db, image
    decoding, disk) lives here so the route can run it in the threadpool in one go.

    Args:
        db: Database session.
        gallery_id: Gallery the photo goes in.
        file_content: The uploaded bytes.
        filename: The upload's original filename.
        title: Photo title.
        description: Photo description.
        display_order: Display order in the gallery.

    Returns:
        The created photo's metadata.

    Raises:
        HTTPException: 404 if the gallery doesn't exist, 400 if the bytes aren't an image.

    Side effects:
        Writes the photo and its thumbnail under PHOTOS_DIR.
    """
    # Verify gallery exists
    gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Gallery not found")

    # Content-type headers are unreliable (some clients send application/octet-stream
    # for HEIC) so validity is checked by actually decoding the image rather than
    # trusting the header.
    file_content, width, height, file_ext, mime_type = decode_and_normalize_image(
        file_content, filename
    )
    file_size = len(file_content)

    # Generate unique filename
    unique_filename = f"{uuid.uuid4()}{file_ext}"

    # Create paths
    photos_base = Path(settings.PHOTOS_DIR)
    gallery_dir = photos_base / f"gallery_{gallery_id}"
    file_path = gallery_dir / unique_filename
    thumbnail_path = gallery_dir / "thumbnails" / unique_filename

    # Save original file
    gallery_dir.mkdir(parents=True, exist_ok=True)
    with file_path.open("wb") as f:
        f.write(file_content)

    # Create thumbnail
    try:
        create_thumbnail(file_path, thumbnail_path)
    except Exception as e:
        # gallery grid falls back to the full image when thumbnail_path is None
        logger.warning(f"thumbnail generation failed for {file_path.name}: {e}")
        thumbnail_path = None

    # Create database record
    db_photo = GalleryPhoto(
        gallery_id=gallery_id,
        filename=filename,
        file_path=str(file_path.relative_to(photos_base)),
        thumbnail_path=str(thumbnail_path.relative_to(photos_base)) if thumbnail_path else None,
        title=title,
        description=description,
        width=width,
        height=height,
        file_size=file_size,
        mime_type=mime_type,
        display_order=display_order
    )

    db.add(db_photo)
    db.commit()
    db.refresh(db_photo)

    return GalleryPhotoRead.model_validate(db_photo)


@router.post("/{gallery_id}/photos", response_model=GalleryPhotoRead, status_code=status.HTTP_201_CREATED)
async def upload_photo(
    gallery_id: int,
    file: UploadFile = File(...),
    title: str | None = Form(None),
    description: str | None = Form(None),
    display_order: int = Form(0),
    db: Session = Depends(get_db),
    _: None = Depends(require_admin),
):
    """
    Upload a photo to a gallery. Async only for reading the upload; the rest runs in
    the threadpool (see _store_photo).

    Args:
        gallery_id: Gallery ID
        file: Image file to upload
        title: Photo title
        description: Photo description
        display_order: Display order in gallery
        db: Database session

    Returns:
        Created photo metadata
    """
    file_content = await file.read()
    return await run_in_threadpool(
        _store_photo, db, gallery_id, file_content, file.filename, title, description, display_order
    )


@router.get("/{gallery_id}/photos", response_model=list[GalleryPhotoRead])
def list_gallery_photos(gallery_id: int, db: Session = Depends(get_db), admin: bool = Depends(is_admin)):
    """
    List all photos in a gallery.

    Args:
        gallery_id: Gallery ID
        db: Database session
        admin: Whether the admin's asking.

    Returns:
        List of photos ordered by display_order

    Raises:
        HTTPException: 404 if the gallery's missing, or private and this isn't the admin.
    """
    gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    visible_gallery(gallery, admin)

    photos = db.query(GalleryPhoto).filter(
        GalleryPhoto.gallery_id == gallery_id
    ).order_by(GalleryPhoto.display_order, GalleryPhoto.created_at).all()

    return photos


@router.get("/photos/{photo_id}", response_model=GalleryPhotoRead)
def get_photo(photo_id: int, db: Session = Depends(get_db), admin: bool = Depends(is_admin)):
    """
    Get photo metadata.

    Args:
        photo_id: Photo ID
        db: Database session
        admin: Whether the admin's asking.

    Returns:
        Photo metadata

    Raises:
        HTTPException: 404 if it's missing, or in a private gallery and this isn't the admin.
    """
    photo = db.query(GalleryPhoto).filter(GalleryPhoto.id == photo_id).first()
    if photo is None or not (photo.gallery.is_public or admin):
        raise HTTPException(status_code=404, detail=PHOTO_NOT_FOUND)

    return photo


@router.get("/photos/{photo_id}/file")
def get_photo_file(photo_id: int, thumbnail: bool = False, db: Session = Depends(get_db)):
    """
    Get photo file (original or thumbnail).
    
    Args:
        photo_id: Photo ID
        thumbnail: If True, return thumbnail instead of original
        db: Database session
        
    Returns:
        Image file
    """
    photo = db.query(GalleryPhoto).filter(GalleryPhoto.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    
    photos_base = Path(settings.PHOTOS_DIR)

    # old uploads may still be stored sideways -- straighten them on first view
    if fix_legacy_orientation(photo, photos_base):
        db.commit()
    
    if thumbnail and photo.thumbnail_path:
        file_path = photos_base / photo.thumbnail_path
    else:
        file_path = photos_base / photo.file_path
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Photo file not found")
    
    return FileResponse(file_path, media_type=photo.mime_type)


@router.patch("/photos/{photo_id}", response_model=GalleryPhotoRead)
def update_photo(
    photo_id: int,
    photo_update: GalleryPhotoUpdate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin),
):
    """
    Update photo metadata.
    
    Args:
        photo_id: Photo ID
        photo_update: Fields to update
        db: Database session
        
    Returns:
        Updated photo
    """
    db_photo = db.query(GalleryPhoto).filter(GalleryPhoto.id == photo_id).first()
    if not db_photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    
    update_data = photo_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_photo, field, value)
    
    db.commit()
    db.refresh(db_photo)
    
    return db_photo


@router.delete("/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_photo(
    photo_id: int,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin),
):
    """
    Delete a photo.
    
    Args:
        photo_id: Photo ID
        db: Database session
    """
    db_photo = db.query(GalleryPhoto).filter(GalleryPhoto.id == photo_id).first()
    if not db_photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    
    # Delete files from disk
    photos_base = Path(settings.PHOTOS_DIR)
    file_path = photos_base / db_photo.file_path
    if file_path.exists():
        file_path.unlink()
    
    if db_photo.thumbnail_path:
        thumb_path = photos_base / db_photo.thumbnail_path
        if thumb_path.exists():
            thumb_path.unlink()
    
    db.delete(db_photo)
    db.commit()

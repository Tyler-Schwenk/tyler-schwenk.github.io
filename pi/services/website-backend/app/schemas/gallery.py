"""Photo gallery schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


# Gallery Schemas
class GalleryBase(BaseModel):
    """Base gallery fields for creation and updates."""
    name: str = Field(..., min_length=1, max_length=200, description="Gallery name")
    description: str | None = Field(None, max_length=5000, description="Gallery description")
    slug: str = Field(..., min_length=1, max_length=200, description="URL-friendly identifier")
    is_public: bool = Field(default=True, description="Whether gallery is publicly visible")


class GalleryCreate(GalleryBase):
    """Schema for creating a new gallery."""
    pass


class GalleryUpdate(BaseModel):
    """Schema for updating an existing gallery. All fields optional."""
    name: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = Field(None, max_length=5000)
    slug: str | None = Field(None, min_length=1, max_length=200)
    is_public: bool | None = None
    display_order: int | None = None


class GalleryPhotoBase(BaseModel):
    """Base gallery photo fields."""
    title: str | None = Field(None, max_length=200, description="Photo title")
    description: str | None = Field(None, max_length=5000, description="Photo description")
    display_order: int = Field(default=0, description="Display order in gallery")


class GalleryPhotoCreate(GalleryPhotoBase):
    """Schema for creating a new photo (metadata only, file uploaded separately)."""
    gallery_id: int


class GalleryPhotoUpdate(BaseModel):
    """Schema for updating photo metadata."""
    title: str | None = Field(None, max_length=200)
    description: str | None = Field(None, max_length=5000)
    display_order: int | None = None


class GalleryPhotoRead(GalleryPhotoBase):
    """Gallery photo data returned in API responses."""
    id: int
    gallery_id: int
    filename: str
    file_path: str
    thumbnail_path: str | None = None
    width: int | None = None
    height: int | None = None
    file_size: int | None = None
    mime_type: str | None = None
    created_at: datetime
    
    model_config = ConfigDict(from_attributes=True)


class GalleryRead(GalleryBase):
    """Gallery data returned in API responses."""
    id: int
    display_order: int = 0
    created_at: datetime
    updated_at: datetime | None = None
    photo_count: int | None = Field(None, description="Number of photos in gallery")
    
    model_config = ConfigDict(from_attributes=True)


class GalleryWithPhotos(GalleryRead):
    """Gallery with all photos included."""
    photos: list[GalleryPhotoRead] = []
    
    model_config = ConfigDict(from_attributes=True)

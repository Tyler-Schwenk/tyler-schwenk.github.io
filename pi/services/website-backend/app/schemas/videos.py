"""Video schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


# Video Schemas
class VideoBase(BaseModel):
    """Base video fields for creation and updates."""
    title: str = Field(..., min_length=1, max_length=200, description="Video title")
    description: str | None = Field(None, max_length=5000, description="Video description")
    slug: str = Field(..., min_length=1, max_length=200, description="URL-friendly identifier")
    is_public: bool = Field(default=True, description="Whether video is publicly accessible")


class VideoCreate(VideoBase):
    """Schema for creating a new video."""
    pass


class VideoUpdate(BaseModel):
    """Schema for updating an existing video. All fields optional."""
    title: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = Field(None, max_length=5000)
    slug: str | None = Field(None, min_length=1, max_length=200)
    is_public: bool | None = None


class VideoRead(VideoBase):
    """Video data returned in API responses."""
    id: int
    filename: str
    file_path: str
    thumbnail_path: str | None = None
    width: int | None = None
    height: int | None = None
    duration: int | None = None
    file_size: int | None = None
    mime_type: str | None = None
    has_public_cut: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

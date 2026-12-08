"""Video model."""

from pathlib import Path

from app.database import Base
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Integer,
    String,
    Text,
)
from sqlalchemy.sql import func

PUBLIC_CUT_SUFFIX = "-public"


class Video(Base):
    """
    Video model representing a hosted video file.
    
    Attributes:
        id: Unique identifier
        filename: Original uploaded filename
        file_path: Path to stored video file on disk
        thumbnail_path: Path to video thumbnail/poster image
        title: Video title
        description: Video description
        width: Video width in pixels
        height: Video height in pixels
        duration: Video duration in seconds
        file_size: File size in bytes
        mime_type: Video MIME type (e.g., video/mp4)
        is_public: Whether video is publicly accessible
        slug: URL-friendly identifier for the video
        created_at: Timestamp of upload
    """
    __tablename__ = "videos"
    
    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    thumbnail_path = Column(String(500), nullable=True)
    title = Column(String(200), nullable=False, index=True)
    description = Column(Text, nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    duration = Column(Integer, nullable=True)
    file_size = Column(Integer, nullable=True)
    mime_type = Column(String(100), nullable=True)
    is_public = Column(Boolean, default=True, nullable=False)
    slug = Column(String(200), unique=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    @property
    def public_cut_path(self) -> Path:
        """where an edited cut for logged-out viewers goes, e.g. bugs-public.mp4 next to bugs.mp4."""
        path = Path(self.file_path)
        return path.with_name(f"{path.stem}{PUBLIC_CUT_SUFFIX}{path.suffix}")

    @property
    def has_public_cut(self) -> bool:
        return self.public_cut_path.exists()

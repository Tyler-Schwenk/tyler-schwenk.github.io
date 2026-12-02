"""Dental records model: the links Tyler hands dentists to see his records."""

from app.database import Base
from sqlalchemy import (
    Column,
    DateTime,
    Integer,
    String,
)
from sqlalchemy.sql import func


class DentalShareLink(Base):
    """
    DentalShareLink model: one link that lets someone read Tyler's dental records.

    The token itself is only shown once, when the link's made. Only its sha256 is kept,
    so a leaked database doesn't leak working links. Revoking a link deletes its row.

    Attributes:
        id: Unique identifier
        label: Who it's for, like "Dr. Qadeer's office"
        token_hash: sha256 hex of the token
        created_at: When it was made
        expires_at: When it stops working (UTC, no zone)
        last_used_at: When it was last used to read anything, or None if never
    """
    __tablename__ = "dental_share_links"

    id = Column(Integer, primary_key=True, index=True)
    label = Column(String(100), nullable=False)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    last_used_at = Column(DateTime, nullable=True)

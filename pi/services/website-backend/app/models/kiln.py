"""Kiln models: temperature readings, firings, the kiln editor login, and firing notes and photos."""

from app.database import Base
from app.schemas import (
    MAX_KILN_FIRING_NAME_LENGTH,
)
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.sql import func


class KilnReading(Base):
    """
    KilnReading model: one temperature reading from the kiln logger on castpi.

    boot_id + seq identify a reading, so a retried batch can't store it twice.

    Attributes:
        id: Unique identifier
        boot_id: The logger Pi's boot id when it took the reading
        seq: The reading's number within that boot
        recorded_at: When it was taken, naive UTC, worked out by the backend from the
            reading's age because the logger Pi has no real-time clock
        thermocouple_c: Kiln temperature, null when the amp reports a fault
        cold_junction_c: The amp's own temperature
        fault_status: The amp's raw fault register, 0 means no fault
    """
    __tablename__ = "kiln_readings"
    __table_args__ = (UniqueConstraint("boot_id", "seq", name="uq_kiln_readings_boot_seq"),)

    id = Column(Integer, primary_key=True, index=True)
    boot_id = Column(String(36), nullable=False)
    seq = Column(Integer, nullable=False)
    recorded_at = Column(DateTime, nullable=False, index=True)
    thermocouple_c = Column(Float, nullable=True)
    cold_junction_c = Column(Float, nullable=False)
    fault_status = Column(Integer, nullable=False)


class KilnFiring(Base):
    """
    KilnFiring model: one firing, as a time range plus a summary.

    Detected automatically from readings (see app/kiln_firings.py). The curve itself comes
    from the kiln_readings in this time range. All times are naive UTC.

    Attributes:
        id: Unique identifier
        started_at: The first reading above the start temperature
        ended_at: When it finished, null while in progress
        last_reading_at: The newest reading with a temperature so far
        peak_c: The hottest reading
        peak_at: When that was
        name: What Jude calls it, like "Bisque #4". Null until he names it. Always public
        description: What's in it, how it went. Null until he writes one. Always public
    """
    __tablename__ = "kiln_firings"

    id = Column(Integer, primary_key=True, index=True)
    started_at = Column(DateTime, nullable=False, index=True)
    ended_at = Column(DateTime, nullable=True, index=True)
    last_reading_at = Column(DateTime, nullable=False)
    peak_c = Column(Float, nullable=False)
    peak_at = Column(DateTime, nullable=False)
    name = Column(String(MAX_KILN_FIRING_NAME_LENGTH), nullable=True)
    description = Column(Text, nullable=True)


class KilnEditor(Base):
    """
    KilnEditor model: a login that can only write kiln notes and photos (Jude's).

    Kept out of the users table so a kiln login can never be mistaken for the admin
    account. These logins get tokens with the "kiln" scope, which require_admin turns
    away (see app/dependencies.py). Created with scripts/create_kiln_editor.py.

    Attributes:
        id: Unique identifier
        username: What they log in with
        hashed_password: bcrypt hash, never the password itself
        created_at: When the login was made
    """
    __tablename__ = "kiln_editors"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class KilnNote(Base):
    """
    KilnNote model: a note on a firing, either about the whole firing or pinned to a moment.

    Attributes:
        id: Unique identifier
        firing_id: The firing it's about
        body: The note's text
        noted_at: The moment in the firing it's pinned to, naive UTC. Null for a general note
        is_public: Whether people who aren't logged in can see it
        created_at: When it was written
        updated_at: When it was last changed
    """
    __tablename__ = "kiln_notes"

    id = Column(Integer, primary_key=True, index=True)
    firing_id = Column(Integer, ForeignKey("kiln_firings.id"), nullable=False, index=True)
    body = Column(Text, nullable=False)
    noted_at = Column(DateTime, nullable=True)
    is_public = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class KilnPhoto(Base):
    """
    KilnPhoto model: a photo of what came out of a firing.

    Files live under settings.KILN_PHOTOS_DIR, in a folder per firing.

    Attributes:
        id: Unique identifier
        firing_id: The firing it's from
        filename: The uploaded file's original name
        file_path: Path to the image, relative to KILN_PHOTOS_DIR
        thumbnail_path: Path to its thumbnail, null if making one failed
        width: Width in pixels
        height: Height in pixels
        file_size: Size in bytes
        mime_type: Its content type, like image/jpeg
        is_public: Whether people who aren't logged in can see it
        created_at: When it was uploaded
    """
    __tablename__ = "kiln_photos"

    id = Column(Integer, primary_key=True, index=True)
    firing_id = Column(Integer, ForeignKey("kiln_firings.id"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    thumbnail_path = Column(String(500), nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    file_size = Column(Integer, nullable=True)
    mime_type = Column(String(100), nullable=True)
    is_public = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

"""Kiln schemas: readings, firings, notes and photos."""

from datetime import UTC, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

# Kiln Schemas
# most readings the logger sends at once. matches MAX_BATCH_SIZE in kiln_logger.py
MAX_KILN_BATCH_SIZE = 500


BOOT_ID_LENGTH = 36


# type k's range is about -270 to 1372 c, so anything outside these isn't a real reading
MIN_KILN_TEMP_C = -273.15


MAX_KILN_TEMP_C = 1500


MAX_KILN_FAULT_STATUS = 255


def as_utc(value: datetime | None) -> datetime | None:
    """
    Marks a naive UTC time from the kiln tables as UTC, so responses say so.

    Args:
        value: A naive UTC datetime, or None.

    Returns:
        Optional[datetime]: The same moment with its timezone set, or None.
    """
    return None if value is None else value.replace(tzinfo=UTC)


class KilnReadingIn(BaseModel):
    """One reading from the kiln logger. Carries its age, since the logger has no real clock."""
    seq: int = Field(ge=0)
    age_s: float = Field(ge=0)
    thermocouple_c: float | None = Field(default=None, ge=MIN_KILN_TEMP_C, le=MAX_KILN_TEMP_C)
    cold_junction_c: float = Field(ge=MIN_KILN_TEMP_C, le=MAX_KILN_TEMP_C)
    fault_status: int = Field(ge=0, le=MAX_KILN_FAULT_STATUS)


class KilnReadingBatch(BaseModel):
    """A batch of readings from one boot of the kiln logger."""
    boot_id: str = Field(min_length=BOOT_ID_LENGTH, max_length=BOOT_ID_LENGTH)
    readings: list[KilnReadingIn] = Field(min_length=1, max_length=MAX_KILN_BATCH_SIZE)


class KilnBatchResult(BaseModel):
    """How a batch went: readings newly stored, and ones already stored by an earlier try."""
    stored: int
    duplicates: int


class KilnReadingRead(BaseModel):
    """A stored kiln reading. thermocouple_c is null when the amp reported a fault."""
    model_config = ConfigDict(from_attributes=True)

    recorded_at: datetime
    thermocouple_c: float | None = None
    cold_junction_c: float
    fault_status: int

    @field_validator("recorded_at")
    @classmethod
    def mark_as_utc(cls, value: datetime) -> datetime:
        """The table stores naive UTC, so this says so in the response."""
        return as_utc(value)


class KilnFiringRead(BaseModel):
    """A firing's summary. ended_at is null while it's in progress, name and description until Jude writes them."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    started_at: datetime
    ended_at: datetime | None = None
    last_reading_at: datetime
    peak_c: float
    peak_at: datetime
    name: str | None = None
    description: str | None = None

    @field_validator("started_at", "ended_at", "last_reading_at", "peak_at")
    @classmethod
    def mark_as_utc(cls, value: datetime | None) -> datetime | None:
        """The table stores naive UTC, so this says so in the response."""
        return as_utc(value)


class KilnCurvePoint(BaseModel):
    """A point on a firing's curve. thermocouple_c is null when the probe had a fault."""
    recorded_at: datetime
    thermocouple_c: float | None = None

    @field_validator("recorded_at")
    @classmethod
    def mark_as_utc(cls, value: datetime) -> datetime:
        """The table stores naive UTC, so this says so in the response."""
        return as_utc(value)


class KilnFiringCurve(BaseModel):
    """A firing and its curve. bucket_s is how much time each point averages over."""
    firing: KilnFiringRead
    bucket_s: int
    points: list[KilnCurvePoint]


class KilnStatus(BaseModel):
    """
    The kiln page's live readout.

    Temperature and rates are null while the logger's offline or the probe has a fault.
    The rates are degrees C per hour, negative when cooling. With no reading at the start
    of a rate's window, it uses what's inside the window, and it's null if that's under
    a third of the window. outdoor_forecast_c is the average outdoor temperature forecast
    for the next 12 hours. It's null with no firing in progress, or with no recent forecast.
    """
    online: bool
    last_reading_at: datetime | None = None
    thermocouple_c: float | None = None
    fault_status: int | None = None
    rise_30m_c_per_h: float | None = None
    rise_60m_c_per_h: float | None = None
    outdoor_forecast_c: float | None = None
    firing: KilnFiringRead | None = None

    @field_validator("last_reading_at")
    @classmethod
    def mark_as_utc(cls, value: datetime | None) -> datetime | None:
        """The table stores naive UTC, so this says so in the response."""
        return as_utc(value)


# Kiln journal schemas: a firing's name, and notes and photos on it, written by the kiln editor login
MAX_KILN_NOTE_LENGTH = 5000


# long enough for "Glaze firing, cone 10 reduction, the big plates"
MAX_KILN_FIRING_NAME_LENGTH = 100


def clean_note_body(value: str | None) -> str | None:
    """
    Trims a note's text and makes sure something's left.

    Args:
        value: The note text as sent, or None when it's left out.

    Returns:
        Optional[str]: The trimmed text, or None when it was left out.

    Raises:
        ValueError: If the text is only whitespace.
    """
    if value is None:
        return None
    trimmed = value.strip()
    if not trimmed:
        raise ValueError("the note is empty -- write something, or delete the note instead")
    return trimmed


def clean_optional_text(value: str | None) -> str | None:
    """
    Trims a firing's name or description, turning blank into None so it clears.

    Args:
        value: The text as sent, or None.

    Returns:
        Optional[str]: The trimmed text, or None if there's nothing left.
    """
    if value is None:
        return None
    return value.strip() or None


class KilnFiringUpdate(BaseModel):
    """
    Jude's changes to a firing: its name and description, and where it starts and finishes.
    Only the fields sent change. Null or blank clears the name or description, but the times
    can't be null.
    """
    name: str | None = Field(default=None, max_length=MAX_KILN_FIRING_NAME_LENGTH)
    description: str | None = Field(default=None, max_length=MAX_KILN_NOTE_LENGTH)
    started_at: datetime | None = None
    ended_at: datetime | None = None

    @field_validator("name", "description")
    @classmethod
    def trim(cls, value: str | None) -> str | None:
        """Trims the text, and makes blank mean cleared."""
        return clean_optional_text(value)

    @field_validator("started_at", "ended_at")
    @classmethod
    def check_time(cls, value: datetime | None) -> datetime:
        """Rejects null, since a firing always has a start, and a finished one a finish."""
        if value is None:
            raise ValueError("a firing's start or finish can't be null -- send a time, or leave it out to keep it")
        return value


class KilnNoteCreate(BaseModel):
    """A new note. Leave noted_at out for a general note about the whole firing."""
    body: str = Field(max_length=MAX_KILN_NOTE_LENGTH)
    noted_at: datetime | None = None
    is_public: bool = False

    @field_validator("body")
    @classmethod
    def check_body(cls, value: str) -> str:
        """Trims the text and rejects an empty note."""
        return clean_note_body(value)


class KilnNoteUpdate(BaseModel):
    """
    Changes to a note. Only the fields sent change. Sending noted_at as null makes it a
    general note, but body and is_public can't be null.
    """
    body: str | None = Field(default=None, max_length=MAX_KILN_NOTE_LENGTH)
    noted_at: datetime | None = None
    is_public: bool | None = None

    @field_validator("body")
    @classmethod
    def check_body(cls, value: str | None) -> str:
        """Trims the text and rejects an empty or null note."""
        if value is None:
            raise ValueError("body can't be null -- leave it out to keep the current text")
        return clean_note_body(value)

    @field_validator("is_public")
    @classmethod
    def check_is_public(cls, value: bool | None) -> bool:
        """Rejects null, since a note is always either public or private."""
        if value is None:
            raise ValueError("is_public can't be null -- send true or false, or leave it out")
        return value


class KilnNoteRead(BaseModel):
    """A note on a firing. noted_at is null for a general note."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    firing_id: int
    body: str
    noted_at: datetime | None = None
    is_public: bool
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("noted_at", "created_at", "updated_at")
    @classmethod
    def mark_as_utc(cls, value: datetime | None) -> datetime | None:
        """The table stores naive UTC, so this says so in the response."""
        return as_utc(value)


class KilnPhotoUpdate(BaseModel):
    """Changes to a photo. Right now that's just who can see it."""
    is_public: bool


class KilnPhotoRead(BaseModel):
    """A photo from a firing. Its image is at /kiln/photos/{id}/file."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    firing_id: int
    width: int | None = None
    height: int | None = None
    is_public: bool
    created_at: datetime

    @field_validator("created_at")
    @classmethod
    def mark_as_utc(cls, value: datetime) -> datetime:
        """The table stores naive UTC, so this says so in the response."""
        return as_utc(value)

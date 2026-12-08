"""
Dental records schemas: the manifest that describes Tyler's records, and share links.

The manifest (records.json in DENTAL_DIR) is written by hand on the laptop next to the
files and synced to the Pi (pi/docs/services/dental-records.md). It's validated here
every time it's read, so a typo shows up as a clear 503 instead of a broken page.
"""

import datetime as dt
import re
from collections import Counter
from pathlib import PurePosixPath
from typing import Literal

from pydantic import BaseModel, Field, model_validator

MAX_DENTAL_SHARE_LABEL_LENGTH = 100
DEFAULT_DENTAL_SHARE_DAYS = 30
MAX_DENTAL_SHARE_DAYS = 365
# universal numbering, adult teeth: 1-32
TOOTH_NUMBER_PATTERN = r"^([1-9]|[12][0-9]|3[0-2])$"

# what kind of document a record is. the page groups and filters by these
DentalRecordCategory = Literal[
    "report",
    "clinical-notes",
    "perio-chart",
    "imaging",
    "treatment-plan",
    "consent",
    "prescription",
    "visit-slip",
    "lab",
    "insurance",
    "registration",
    "other",
]

# what sort of visit it was. the timeline filters by these
DentalVisitKind = Literal["exam", "procedure", "follow-up", "cleaning", "consult", "other"]


class DentalPatient(BaseModel):
    """Who the records are for, so a dentist can match them to their chart."""
    name: str
    dob: dt.date | None = None


class DentalKeyDate(BaseModel):
    """
    A "when was the last..." date a new dentist checks first, like the last cleaning or the
    last full mouth x-rays.

    Attributes:
        label: What it is ("Last cleaning").
        date: When, or None if it's not in the records.
        note: Anything that goes with it ("periodontist wants every 3-4 months").
    """
    label: str
    date: dt.date | None = None
    note: str | None = None


class DentalOverview(BaseModel):
    """
    The snapshot at the top of the page, written for a dentist taking the patient on.

    Attributes:
        reason: Why he's seeing this dentist, so the office can book the right one.
        summary: A few sentences on the history, in the third person.
        alerts: Medical things to know before treating (allergies, medications, anesthesia,
            anything to follow up).
        good_to_know: Other background (habits, history, tissue type).
        open_items: What's still to do or keep an eye on.
        key_dates: Last cleaning, last x-rays and the like.
        not_included: Records known to exist that aren't here, so a dentist knows the gaps.
        key_records: Ids of the few files worth opening first (reports, perio chart, plans).
    """
    reason: str | None = None
    summary: str
    alerts: list[str] = Field(default_factory=list)
    good_to_know: list[str] = Field(default_factory=list)
    open_items: list[str] = Field(default_factory=list)
    key_dates: list[DentalKeyDate] = Field(default_factory=list)
    not_included: list[str] = Field(default_factory=list)
    key_records: list[str] = Field(default_factory=list)


class DentalToothStatus(BaseModel):
    """
    Where one tooth, or a run of teeth sharing one thing (a retainer wire), stands now.

    Attributes:
        teeth: Universal tooth numbers, as strings ("30").
        status: A short line ("Crown, root canal retreated").
        detail: The history behind it, a sentence or three.
        watch: Needs keeping an eye on, so the page flags it.
    """
    teeth: list[str] = Field(min_length=1)
    status: str
    detail: str | None = None
    watch: bool = False

    @model_validator(mode="after")
    def _real_teeth(self) -> "DentalToothStatus":
        """Turns away anything that isn't a tooth number 1-32."""
        bad = [tooth for tooth in self.teeth if not re.fullmatch(TOOTH_NUMBER_PATTERN, tooth)]
        if bad:
            raise ValueError(f"tooth status {self.status!r}: {bad} aren't tooth numbers 1-32")
        return self


class DentalProvider(BaseModel):
    """A dentist or practice, referenced by id from visits and records."""
    id: str
    name: str
    role: str
    practice: str | None = None
    address: str | None = None
    phone: str | None = None
    fax: str | None = None
    email: str | None = None
    website: str | None = None


class DentalVisit(BaseModel):
    """
    One appointment on the timeline.

    Attributes:
        date: When it was.
        provider: A provider id.
        kind: What sort of visit, for filtering the timeline.
        title: Short name, like "Crown lengthening #31".
        summary: What happened, in plain words.
        clinical_notes: The chart notes from that day, as written, for a dentist to read.
        teeth: Universal tooth numbers involved, as strings ("24").
        records: Ids of the records from this visit.
    """
    date: dt.date
    provider: str
    kind: DentalVisitKind
    title: str
    summary: str
    clinical_notes: str | None = None
    teeth: list[str] = Field(default_factory=list)
    records: list[str] = Field(default_factory=list)


class DentalRecord(BaseModel):
    """
    One file.

    Attributes:
        id: Stable id, used in its url. Letters, digits and dashes.
        file: Path to it under DENTAL_DIR, forward slashes, no "..".
        title: What it is.
        category: What kind of document it is.
        date: The date it's about (the visit, or the date on it), if it has one.
        provider: A provider id, if it came from one.
        teeth: Universal tooth numbers it shows or is about, so imaging can be compared
            tooth by tooth over time.
        notes: Anything worth saying about it ("duplicate of ...", "page 1 of 2").
        private: Paperwork that's not about care (registration, insurance, billing). Only
            the admin sees it; share links don't, not even in the zip.
    """
    id: str = Field(pattern=r"^[a-z0-9-]+$")
    file: str
    title: str
    category: DentalRecordCategory
    date: dt.date | None = None
    provider: str | None = None
    teeth: list[str] = Field(default_factory=list)
    notes: str | None = None
    private: bool = False

    @model_validator(mode="after")
    def _file_stays_inside(self) -> "DentalRecord":
        """Turns away paths that could point outside DENTAL_DIR."""
        path = PurePosixPath(self.file)
        if path.is_absolute() or ".." in path.parts or "\\" in self.file:
            raise ValueError(f"record {self.id}: file must be a relative path inside the dental folder, got {self.file!r}")
        return self


class DentalManifest(BaseModel):
    """
    Everything the page shows, from records.json.

    Attributes:
        patient: Who it's for.
        updated: When the manifest was last brought up to date.
        overview: The snapshot at the top.
        tooth_status: Where each tooth with any history stands now.
        providers: Every dentist and practice.
        visits: The timeline.
        records: Every file.
    """
    patient: DentalPatient
    updated: dt.date
    overview: DentalOverview
    tooth_status: list[DentalToothStatus] = Field(default_factory=list)
    providers: list[DentalProvider]
    visits: list[DentalVisit]
    records: list[DentalRecord]

    @model_validator(mode="after")
    def _references_resolve(self) -> "DentalManifest":
        """Checks ids are unique and every provider and record a visit names exists."""
        provider_ids = [provider.id for provider in self.providers]
        record_ids = [record.id for record in self.records]
        _ensure_unique(provider_ids, "provider")
        _ensure_unique(record_ids, "record")
        known_providers = set(provider_ids)
        known_records = set(record_ids)
        for visit in self.visits:
            if visit.provider not in known_providers:
                raise ValueError(f"visit {visit.date} ({visit.title}): unknown provider {visit.provider!r}")
            missing = [record_id for record_id in visit.records if record_id not in known_records]
            if missing:
                raise ValueError(f"visit {visit.date} ({visit.title}): unknown records {missing}")
        for record in self.records:
            if record.provider is not None and record.provider not in known_providers:
                raise ValueError(f"record {record.id}: unknown provider {record.provider!r}")
        # private ones would show to the admin only and need dropping for share links: not worth it
        shareable = {record.id for record in self.records if not record.private}
        bad_keys = [record_id for record_id in self.overview.key_records if record_id not in shareable]
        if bad_keys:
            raise ValueError(f"overview.key_records: {bad_keys} aren't records, or are private")
        return self

    def record(self, record_id: str) -> DentalRecord | None:
        """
        Finds a record by id.

        Args:
            record_id: The record's id.

        Returns:
            DentalRecord | None: The record, or None if there isn't one.
        """
        return next((record for record in self.records if record.id == record_id), None)

    def without_private(self) -> "DentalManifest":
        """
        The manifest as a share link sees it: no private records, and visits no longer
        point at them.

        Returns:
            DentalManifest: A copy without the private records.
        """
        shared = [record for record in self.records if not record.private]
        shared_ids = {record.id for record in shared}
        visits = [
            visit.model_copy(update={"records": [record_id for record_id in visit.records if record_id in shared_ids]})
            for visit in self.visits
        ]
        return self.model_copy(update={"records": shared, "visits": visits})


def _ensure_unique(ids: list[str], what: str) -> None:
    """
    Raises if any id shows up twice.

    Args:
        ids: The ids.
        what: What they're ids of, for the error.

    Raises:
        ValueError: Naming the repeated ids.
    """
    repeated = sorted(item for item, count in Counter(ids).items() if count > 1)
    if repeated:
        raise ValueError(f"{what} ids must be unique, these repeat: {repeated}")


class DentalViewer(BaseModel):
    """Who's looking: the admin, or someone with a share link (its label and expiry)."""
    kind: Literal["admin", "share"]
    label: str | None = None
    expires_at: dt.datetime | None = None


class DentalRecordsRead(DentalManifest):
    """The manifest plus who's looking, for GET /dental."""
    viewer: DentalViewer


class DentalShareCreate(BaseModel):
    """A new share link: who it's for and how long it works."""
    label: str = Field(min_length=1, max_length=MAX_DENTAL_SHARE_LABEL_LENGTH)
    expires_in_days: int = Field(default=DEFAULT_DENTAL_SHARE_DAYS, ge=1, le=MAX_DENTAL_SHARE_DAYS)


class DentalShareRead(BaseModel):
    """A share link as the admin sees it. The token isn't kept, so it's not here."""
    id: int
    label: str
    created_at: dt.datetime
    expires_at: dt.datetime
    last_used_at: dt.datetime | None = None
    expired: bool

    model_config = {"from_attributes": True}


class DentalShareCreated(DentalShareRead):
    """A share link just made: the only time its token is ever shown."""
    token: str

"""
Tyler's dental records on disk: reading the manifest, finding a record's file, and
packing everything into one zip for a dentist to download.

The files and records.json live in DENTAL_DIR (the SSD's dental/ folder), copied there
from the laptop by pi/scripts/sync_dental.py. Nothing here writes to that folder.
See pi/docs/services/dental-records.md.
"""

import datetime as dt
import json
import logging
import mimetypes
import tempfile
import zipfile
from pathlib import Path

from app.config import settings
from app.schemas.dental import DentalKeyDate, DentalManifest, DentalRecord, DentalToothStatus
from pydantic import ValidationError

logger = logging.getLogger(__name__)

MANIFEST_FILENAME = "records.json"
# the plain-text summary put at the top of the zip, for whoever opens it
ZIP_SUMMARY_FILENAME = "README.txt"
ZIP_FILES_FOLDER = "records"
FALLBACK_MEDIA_TYPE = "application/octet-stream"


class DentalRecordsUnavailable(Exception):
    """The manifest is missing or broken, so nothing can be shown. The message says how to fix it."""


def dental_dir() -> Path:
    """
    The folder the records live in.

    Returns:
        Path: DENTAL_DIR.
    """
    return Path(settings.DENTAL_DIR)


def load_manifest() -> DentalManifest:
    """
    Reads and validates records.json. Read fresh every time: it's small, and a sync shows
    up straight away.

    Returns:
        DentalManifest: The validated manifest.

    Raises:
        DentalRecordsUnavailable: If it's missing, isn't json, or doesn't match the schema.
    """
    path = dental_dir() / MANIFEST_FILENAME
    if not path.is_file():
        raise DentalRecordsUnavailable(
            f"no {MANIFEST_FILENAME} in {path.parent} -- run pi/scripts/sync_dental.py from the laptop to copy the records over"
        )
    try:
        return DentalManifest.model_validate(json.loads(path.read_text(encoding="utf-8")))
    except (json.JSONDecodeError, ValidationError) as exc:
        logger.error("dental: %s is broken: %s", path, exc)
        raise DentalRecordsUnavailable(
            f"{MANIFEST_FILENAME} is broken ({exc.__class__.__name__}) -- fix it on the laptop and sync again; the backend log has the details"
        ) from exc


def record_path(record: DentalRecord) -> Path | None:
    """
    Where a record's file is, if it's there.

    Args:
        record: The record. Its path was already checked to stay inside DENTAL_DIR.

    Returns:
        Path | None: The file, or None if it's missing.
    """
    path = dental_dir() / record.file
    return path if path.is_file() else None


def media_type(path: Path) -> str:
    """
    A file's content type, from its extension.

    Args:
        path: The file.

    Returns:
        str: Like "application/pdf", or application/octet-stream if it's unknown.
    """
    guessed, _ = mimetypes.guess_type(path.name)
    return guessed or FALLBACK_MEDIA_TYPE


def summary_text(manifest: DentalManifest) -> str:
    """
    The manifest as plain text: who, why he's coming in, the snapshot (alerts, key dates,
    current teeth, open items), the timeline and an index of the files, newest first.
    Goes in the zip as README.txt, so the download makes sense without the website.

    Args:
        manifest: The manifest.

    Returns:
        str: The summary.
    """
    providers = {provider.id: provider for provider in manifest.providers}
    lines = [f"Dental records: {manifest.patient.name}"]
    if manifest.patient.dob:
        lines.append(f"Date of birth: {manifest.patient.dob.isoformat()}")
    overview = manifest.overview
    lines += [f"Summary updated: {manifest.updated.isoformat()}", ""]
    if overview.reason:
        lines += ["WHY HE'S COMING IN", overview.reason, ""]
    lines += _bullet_section("ALERTS", overview.alerts)
    lines += _bullet_section("KEY DATES", [_key_date_line(key_date) for key_date in overview.key_dates])
    lines += _bullet_section("CURRENT TEETH", [_tooth_status_line(status) for status in manifest.tooth_status])
    lines += _bullet_section("OPEN ITEMS", overview.open_items)
    lines += _bullet_section("GOOD TO KNOW", overview.good_to_know)
    lines += _bullet_section("NOT INCLUDED", overview.not_included)
    lines += ["HISTORY IN BRIEF", overview.summary, ""]

    lines.append("PROVIDERS")
    for provider in manifest.providers:
        contact = ", ".join(part for part in (provider.practice, provider.address, provider.phone) if part)
        lines.append(f"- {provider.name} ({provider.role}){': ' + contact if contact else ''}")
    lines.append("")

    lines.append("TIMELINE (newest first)")
    for visit in sorted(manifest.visits, key=lambda visit: visit.date, reverse=True):
        teeth = f" [teeth {', '.join(visit.teeth)}]" if visit.teeth else ""
        lines.append(f"{visit.date.isoformat()}  {visit.title}{teeth} -- {providers[visit.provider].name}")
        lines.append(f"    {visit.summary}")
        if visit.clinical_notes:
            lines.append("    Clinical notes:")
            lines += [f"      {note_line}" for note_line in visit.clinical_notes.splitlines()]
    lines.append("")

    lines.append(f"FILES (in the {ZIP_FILES_FOLDER}/ folder, newest first)")
    for record in sorted(manifest.records, key=lambda record: record.date or dt.date.min, reverse=True):
        when = record.date.isoformat() if record.date else "undated"
        lines.append(f"- {when}  {record.title}: {Path(record.file).name}")
    return "\n".join(lines) + "\n"


def _key_date_line(key_date: DentalKeyDate) -> str:
    """
    A key date as one line.

    Args:
        key_date: The key date.

    Returns:
        str: Like "Last cleaning: 2025-09-04 (every 3-4 months)".
    """
    when = key_date.date.isoformat() if key_date.date else "not in these records"
    return f"{key_date.label}: {when}{f' ({key_date.note})' if key_date.note else ''}"


def _tooth_status_line(status: DentalToothStatus) -> str:
    """
    A tooth status as one line.

    Args:
        status: The tooth status.

    Returns:
        str: Like "#31 [watch]: Crown ... -- the detail".
    """
    teeth = ", ".join(f"#{tooth}" for tooth in status.teeth)
    flag = " [watch]" if status.watch else ""
    return f"{teeth}{flag}: {status.status}{f' -- {status.detail}' if status.detail else ''}"


def _bullet_section(heading: str, items: list[str]) -> list[str]:
    """
    A heading and its bullets, or nothing if there are none.

    Args:
        heading: The heading.
        items: The bullets.

    Returns:
        list[str]: Lines, ending in a blank one.
    """
    if not items:
        return []
    return [heading, *(f"- {item}" for item in items), ""]


def build_zip(manifest: DentalManifest) -> tuple[Path, list[str]]:
    """
    Packs README.txt and every record's file into a zip in a temp file. Records whose file
    is missing are left out and listed, rather than failing the whole download.

    Args:
        manifest: The manifest.

    Returns:
        tuple[Path, list[str]]: The zip (the caller deletes it once it's sent), and the ids
            of records that were left out.
    """
    missing: list[str] = []
    # delete=False since it's sent after this returns. ZIP_STORED: pdfs and jpgs barely compress
    with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as handle:
        zip_path = Path(handle.name)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED) as archive:
        archive.writestr(ZIP_SUMMARY_FILENAME, summary_text(manifest))
        for record in manifest.records:
            path = record_path(record)
            if path is None:
                missing.append(record.id)
                continue
            archive.write(path, arcname=f"{ZIP_FILES_FOLDER}/{record.file}")
    if missing:
        logger.warning("dental: zip left out records with no file on disk: %s", missing)
    return zip_path, missing

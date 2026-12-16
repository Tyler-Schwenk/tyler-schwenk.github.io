"""Read GPSLogger .gpx rides from the inbox into the activity dicts the updater takes."""

import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import gpxpy
from config import (
    GPX_ACTIVITY_TYPE,
    INBOX_DIR,
    LOCAL_TIMEZONE,
    MIN_INBOX_FILE_AGE_S,
    RIDE_NAME_PERIODS,
)
from geopy.distance import great_circle


def list_ready_inbox_files(inbox_dir: Path = INBOX_DIR) -> list[Path]:
    """.gpx files in the inbox that are old enough to have finished uploading, oldest name first."""
    if not inbox_dir.exists():
        return []
    cutoff = time.time() - MIN_INBOX_FILE_AGE_S
    return sorted(
        path for path in inbox_dir.glob("*.gpx")
        if path.is_file() and path.stat().st_mtime <= cutoff
    )


def ride_name(local_start: datetime) -> str:
    for start_hour, word in RIDE_NAME_PERIODS:
        if local_start.hour >= start_hour:
            return f"{word} Ride"
    return "Night Ride"


def first_note(gpx: gpxpy.gpx.GPX) -> str | None:
    """text of the earliest GPSLogger annotation (saved as a named waypoint), if any."""
    notes = [
        waypoint for waypoint in gpx.waypoints
        if waypoint.name and waypoint.name.strip()
    ]
    if not notes:
        return None
    notes.sort(key=lambda waypoint: waypoint.time or datetime.max.replace(tzinfo=UTC))
    return notes[0].name.strip()


def read_gpx_activity(path: Path) -> dict[str, Any]:
    """Parse one gpx file into an activity dict.

    raises ValueError (or a gpxpy error) when the file has no usable points.
    """
    with path.open("r", encoding="utf-8") as file_handle:
        gpx = gpxpy.parse(file_handle)

    points = [
        point
        for track in gpx.tracks
        for segment in track.segments
        for point in segment.points
    ]
    if len(points) < 2:
        raise ValueError(f"only {len(points)} track points, need at least 2")
    if points[0].time is None:
        raise ValueError("first track point has no timestamp")

    start = points[0].time
    start_utc = start.replace(tzinfo=UTC) if start.tzinfo is None else start.astimezone(UTC)
    local_start = start_utc.astimezone(ZoneInfo(LOCAL_TIMEZONE)).replace(tzinfo=None)

    coordinates = [[point.latitude, point.longitude] for point in points]
    distance_m = sum(
        great_circle(previous, current).meters
        for previous, current in zip(coordinates, coordinates[1:], strict=False)
    )

    return {
        "id": f"gpx-{start_utc:%Y%m%dT%H%M%SZ}",
        "name": first_note(gpx) or ride_name(local_start),
        "type": GPX_ACTIVITY_TYPE,
        "date": local_start,
        "distance": round(distance_m, 1),
        "coordinates": coordinates,
    }

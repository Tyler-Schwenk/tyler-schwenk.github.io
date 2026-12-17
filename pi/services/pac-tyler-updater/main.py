"""Entry point for the Pac-Tyler data updater.

by default it ingests GPSLogger .gpx rides from the inbox (the systemd timer runs
this). `--strava --after DATE --before DATE` is a one-off pull from the strava api
for backfilling, which needs a premium account and a token from auth_setup.py.
"""

import argparse
import logging
import os
from collections.abc import Iterable
from datetime import date, datetime
from itertools import batched
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import gpxpy
from config import (
    BATCH_SIZE,
    DOTENV_FILE,
    FAILED_DIR,
    LOCAL_TIMEZONE,
    PAUSE_SPLIT_THRESHOLD_KM,
    PROCESSED_DIR,
    REDIRECT_URI,
    SILENCE_TOKEN_WARNINGS_ENV_VAR,
    TOKEN_FILE,
)
from dotenv import load_dotenv
from update_coverage import update_coverage
from utils.activity_dataset import save_activity_dataset
from utils.file_utils import load_existing_geojson, save_geojson
from utils.geojson_cleaner import clean_geojson
from utils.gpx_source import list_ready_inbox_files, read_gpx_activity
from utils.separate_pauses import split_activities
from utils.strava_client import StravaClient, activities_to_geojson

LOGGING_FORMAT = "%(asctime)s - %(levelname)s - %(message)s"


def configure_logging() -> None:
    logging.basicConfig(level=logging.INFO, format=LOGGING_FORMAT)
    logging.getLogger("stravalib").setLevel(logging.WARNING)
    logging.getLogger("urllib3").setLevel(logging.WARNING)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="update pac-tyler data from the gpx inbox, or backfill from strava"
    )
    parser.add_argument(
        "--strava",
        action="store_true",
        help="pull from the strava api instead of the inbox (needs --after and --before)",
    )
    parser.add_argument("--after", type=date.fromisoformat, help="strava: start date, YYYY-MM-DD")
    parser.add_argument("--before", type=date.fromisoformat, help="strava: end date, YYYY-MM-DD")
    args = parser.parse_args()
    if args.strava and (args.after is None or args.before is None):
        parser.error("--strava needs both --after and --before, e.g. --after 2026-06-30")
    return args


def build_activity_key(properties: dict[str, Any]) -> str:
    """Build a stable identifier for a GeoJSON activity feature, for de-duplication."""
    activity_id = properties.get("activity_id")
    if activity_id is not None:
        return f"id:{activity_id}"

    name = properties.get("name", "")
    date_value = properties.get("date", "")
    distance = properties.get("distance", "")
    return f"meta:{name}|{date_value}|{distance}"


def filter_new_features(
    features: list[dict[str, Any]],
    existing_keys: set[str],
) -> list[dict[str, Any]]:
    """Drop features we already have. existing_keys is updated in place."""
    new_features: list[dict[str, Any]] = []
    for feature in features:
        key = build_activity_key(feature.get("properties", {}))
        if key in existing_keys:
            continue
        existing_keys.add(key)
        new_features.append(feature)
    return new_features


def save_cleaned(combined_geojson: dict[str, Any]) -> None:
    final_geojson = split_activities(combined_geojson, threshold_km=PAUSE_SPLIT_THRESHOLD_KM)
    cleaned_geojson = clean_geojson(final_geojson)
    save_geojson(cleaned_geojson)
    save_activity_dataset(cleaned_geojson)
    logging.info("Saved cleaned GeoJSON with %s features.", len(cleaned_geojson["features"]))


def update_geojson(
    activities: Iterable[dict[str, Any]],
    existing_geojson: dict[str, Any],
) -> int:
    """Merge new activities into the stored GeoJSON in batches and save both data files.

    Returns:
        int: Number of new features added.
    """
    combined_geojson = {
        "type": "FeatureCollection",
        "features": list(existing_geojson.get("features", [])),
    }
    existing_keys = {
        build_activity_key(feature.get("properties", {}))
        for feature in combined_geojson["features"]
    }

    added_count = 0
    for batch in batched(activities, BATCH_SIZE):
        batch_geojson = activities_to_geojson(list(batch))
        new_features = filter_new_features(batch_geojson["features"], existing_keys)
        if not new_features:
            continue
        combined_geojson["features"].extend(new_features)
        save_cleaned(combined_geojson)
        added_count += len(new_features)
        logging.info("Saved %s new activities to GeoJSON.", len(new_features))

    # re-save even with nothing new so the files reflect any cleaner changes
    if not added_count:
        logging.info("No new activities, everything was already in the GeoJSON.")
        save_cleaned(combined_geojson)

    return added_count


def move_into(path: Path, target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    path.replace(target_dir / path.name)


def ingest_inbox() -> None:
    """Merge every ready .gpx file in the inbox, then file each under processed/ or failed/."""
    paths = list_ready_inbox_files()
    if not paths:
        logging.info("Inbox is empty, nothing to do.")
        return

    activities: list[dict[str, Any]] = []
    parsed_paths: list[Path] = []
    for path in paths:
        try:
            activities.append(read_gpx_activity(path))
        except (ValueError, gpxpy.gpx.GPXException) as exc:
            logging.error(
                "Couldn't read %s: %s. Moved it to %s; fix or re-export it and drop it "
                "back in the inbox.",
                path.name,
                exc,
                FAILED_DIR,
            )
            move_into(path, FAILED_DIR)
            continue
        parsed_paths.append(path)

    for activity in activities:
        logging.info(
            "Read %s (%s, %.1f km, %s points).",
            activity["id"],
            activity["name"],
            activity["distance"] / 1000,
            len(activity["coordinates"]),
        )

    added_count = update_geojson(activities, load_existing_geojson())
    for path in parsed_paths:
        move_into(path, PROCESSED_DIR)
    if added_count:
        update_coverage()


def to_local_midnight(value: date) -> datetime:
    return datetime(value.year, value.month, value.day, tzinfo=ZoneInfo(LOCAL_TIMEZONE))


def strava_backfill(after: date, before: date) -> None:
    """Pull activities between two dates from the strava api and merge them in."""
    if DOTENV_FILE.exists():
        load_dotenv(dotenv_path=DOTENV_FILE, override=False)
    client_id = os.getenv("CLIENT_ID")
    client_secret = os.getenv("CLIENT_SECRET")
    if not client_id or not client_secret:
        logging.error(
            "CLIENT_ID and CLIENT_SECRET aren't set. Put them in %s (from the strava "
            "app settings) and rerun.",
            DOTENV_FILE,
        )
        return

    os.environ.setdefault("STRAVA_CLIENT_ID", client_id)
    os.environ.setdefault("STRAVA_CLIENT_SECRET", client_secret)
    os.environ.setdefault(SILENCE_TOKEN_WARNINGS_ENV_VAR, "true")

    strava = StravaClient(client_id=client_id, client_secret=client_secret, redirect_uri=REDIRECT_URI)
    if not strava.authenticate_from_token_file(TOKEN_FILE):
        logging.error(
            "No strava token at %s. Run auth_setup.py on a machine with a browser while "
            "the account has premium, then copy the token here.",
            TOKEN_FILE,
        )
        return

    logging.info("Fetching strava activities from %s to %s.", after, before)
    activities = strava.iter_detailed_activities(to_local_midnight(after), to_local_midnight(before))
    if update_geojson(activities, load_existing_geojson()):
        update_coverage()


def main() -> None:
    configure_logging()
    args = parse_args()
    if args.strava:
        strava_backfill(args.after, args.before)
    else:
        ingest_inbox()
    logging.info("Finished updating GeoJSON.")


if __name__ == "__main__":
    main()

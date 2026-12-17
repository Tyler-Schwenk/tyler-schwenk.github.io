"""Entry point for the Pac-Tyler data updater: ingests GPSLogger .gpx rides from the inbox.

the systemd timer runs this hourly.
"""

import logging
from pathlib import Path
from typing import Any

import gpxpy
from config import FAILED_DIR, PAUSE_SPLIT_THRESHOLD_KM, PROCESSED_DIR
from update_coverage import update_coverage
from utils.activity_dataset import save_activity_dataset
from utils.file_utils import load_existing_geojson, save_geojson
from utils.geojson_cleaner import clean_geojson
from utils.gpx_source import list_ready_inbox_files, read_gpx_feature
from utils.separate_pauses import split_activities

LOGGING_FORMAT = "%(asctime)s - %(levelname)s - %(message)s"


def build_activity_key(properties: dict[str, Any]) -> str:
    """Build a stable identifier for a GeoJSON activity feature, for de-duplication."""
    activity_id = properties.get("activity_id")
    if activity_id is not None:
        return f"id:{activity_id}"

    name = properties.get("name", "")
    date_value = properties.get("date", "")
    distance = properties.get("distance", "")
    return f"meta:{name}|{date_value}|{distance}"


def merge_features(features: list[dict[str, Any]]) -> int:
    """Add the features that aren't stored yet and save both data files.

    Returns:
        int: Number of new features added.
    """
    existing = load_existing_geojson()
    combined = {"type": "FeatureCollection", "features": list(existing.get("features", []))}
    known_keys = {build_activity_key(f.get("properties", {})) for f in combined["features"]}

    new_features = []
    for feature in features:
        key = build_activity_key(feature["properties"])
        if key in known_keys:
            logging.info("%s is already in the GeoJSON, skipping.", feature["properties"]["activity_id"])
            continue
        known_keys.add(key)
        new_features.append(feature)
    if not new_features:
        return 0

    combined["features"].extend(new_features)
    cleaned = clean_geojson(split_activities(combined, threshold_km=PAUSE_SPLIT_THRESHOLD_KM))
    save_geojson(cleaned)
    save_activity_dataset(cleaned)
    logging.info("Saved %s new rides, %s features total.", len(new_features), len(cleaned["features"]))
    return len(new_features)


def move_into(path: Path, target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    path.replace(target_dir / path.name)


def read_inbox() -> tuple[list[dict[str, Any]], list[Path]]:
    """Parse every ready inbox file. unreadable ones go straight to failed/.

    Returns:
        tuple: The ride features, and the paths they came from.
    """
    features: list[dict[str, Any]] = []
    parsed_paths: list[Path] = []
    for path in list_ready_inbox_files():
        try:
            feature = read_gpx_feature(path)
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

        properties = feature["properties"]
        logging.info(
            "Read %s: %s (%s, %.1f km, %s points).",
            path.name,
            properties["activity_id"],
            properties["name"],
            properties["distance"] / 1000,
            len(feature["geometry"]["coordinates"]),
        )
        features.append(feature)
        parsed_paths.append(path)
    return features, parsed_paths


def main() -> None:
    logging.basicConfig(level=logging.INFO, format=LOGGING_FORMAT)
    features, parsed_paths = read_inbox()
    if not features:
        logging.info("No new rides in the inbox.")
        return

    added_count = merge_features(features)
    for path in parsed_paths:
        move_into(path, PROCESSED_DIR)
    if added_count:
        update_coverage()


if __name__ == "__main__":
    main()

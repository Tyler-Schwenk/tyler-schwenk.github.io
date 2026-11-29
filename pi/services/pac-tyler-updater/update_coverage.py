"""Compute what percent of San Diego's streets have been ridden.

reads the Pac-Tyler rides GeoJSON, matches it against the cached OSM street
network for the city limits (minus the no-go areas in
COVERAGE_EXCLUSIONS_FILE, if any), and writes:

- COVERAGE_SUMMARY_FILE: overall and per-highway-type totals
- STREET_STATUS_FILE: every street with how much of it has been ridden

usage:
    python update_coverage.py                    # use cached streets
    python update_coverage.py --refresh-streets  # refetch streets from OSM first
"""

import argparse
import logging
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any

import numpy as np
from config import (
    COUNTED_HIGHWAY_TYPES,
    COVERAGE_ACTIVITY_TYPES,
    COVERAGE_BOUNDARY_NAME,
    COVERAGE_BOUNDARY_RELATION_ID,
    COVERAGE_MATCH_DISTANCE_M,
    COVERAGE_SUMMARY_FILE,
    DATE_TIME_OUTPUT_TIMESPEC,
    GEOJSON_FILE,
    MAX_ALIGNMENT_ANGLE_DEG,
    MAX_RIDE_SEGMENT_M,
    METERS_PER_MILE,
    PERCENT_DECIMALS,
    STREET_PIECE_LENGTH_M,
    STREET_STATUS_FILE,
)
from shapely.geometry import shape
from utils.file_utils import load_existing_geojson, save_geojson, save_json_data
from utils.street_coverage import (
    LocalProjection,
    build_ride_lines,
    build_street_pieces,
    compute_ridden_lengths,
)
from utils.street_network import apply_exclusions, load_exclusions, load_street_network

LOGGING_FORMAT = "%(asctime)s - %(levelname)s - %(message)s"
LENGTH_DECIMALS = 1
FRACTION_DECIMALS = 3
PERCENT_SCALE = 100


def percent(part: float, whole: float) -> float:
    """Return part/whole as a rounded percentage, 0 when whole is 0.

    Args:
        part (float): Numerator.
        whole (float): Denominator.

    Returns:
        float: Percentage rounded to PERCENT_DECIMALS.
    """
    if whole <= 0:
        return 0.0
    return round(PERCENT_SCALE * part / whole, PERCENT_DECIMALS)


def build_summary(
    network: dict[str, Any],
    street_lengths_m: np.ndarray,
    ridden_m: np.ndarray,
    rides_used: int,
    excluded_areas: list[str],
) -> dict[str, Any]:
    """Build the coverage summary that gets written to COVERAGE_SUMMARY_FILE.

    Args:
        network (dict): Street network FeatureCollection, after exclusions.
        street_lengths_m (np.ndarray): Length of each street.
        ridden_m (np.ndarray): Ridden meters of each street.
        rides_used (int): Number of activity features that counted.
        excluded_areas (list): Names of the no-go areas cut out of the boundary.

    Returns:
        dict: Summary with totals, percent ridden and a per-highway-type breakdown.
    """
    by_type: dict[str, dict[str, float]] = defaultdict(lambda: {"total_m": 0.0, "ridden_m": 0.0})
    for feature, total, ridden in zip(network["features"], street_lengths_m, ridden_m, strict=True):
        bucket = by_type[feature["properties"]["highway"]]
        bucket["total_m"] += total
        bucket["ridden_m"] += ridden

    total_m = float(street_lengths_m.sum())
    ridden_total_m = float(ridden_m.sum())
    return {
        "generated_at": datetime.now(UTC).isoformat(timespec=DATE_TIME_OUTPUT_TIMESPEC),
        "boundary_name": COVERAGE_BOUNDARY_NAME,
        "boundary_relation_id": network["boundary_relation_id"],
        "streets_fetched_at": network.get("fetched_at"),
        "excluded_areas": excluded_areas,
        "settings": {
            "match_distance_m": COVERAGE_MATCH_DISTANCE_M,
            "piece_length_m": STREET_PIECE_LENGTH_M,
            "max_ride_segment_m": MAX_RIDE_SEGMENT_M,
            "max_alignment_angle_deg": MAX_ALIGNMENT_ANGLE_DEG,
            "activity_types": list(COVERAGE_ACTIVITY_TYPES),
            "highway_types": list(COUNTED_HIGHWAY_TYPES),
        },
        "activities_counted": rides_used,
        "street_count": len(street_lengths_m),
        "total_length_m": round(total_m, LENGTH_DECIMALS),
        "ridden_length_m": round(ridden_total_m, LENGTH_DECIMALS),
        "total_miles": round(total_m / METERS_PER_MILE, LENGTH_DECIMALS),
        "ridden_miles": round(ridden_total_m / METERS_PER_MILE, LENGTH_DECIMALS),
        "percent_ridden": percent(ridden_total_m, total_m),
        "by_highway_type": {
            highway: {
                "total_miles": round(values["total_m"] / METERS_PER_MILE, LENGTH_DECIMALS),
                "ridden_miles": round(values["ridden_m"] / METERS_PER_MILE, LENGTH_DECIMALS),
                "percent_ridden": percent(values["ridden_m"], values["total_m"]),
            }
            for highway, values in sorted(by_type.items(), key=lambda item: -item[1]["total_m"])
        },
    }


def build_street_status(
    network: dict[str, Any],
    street_lengths_m: np.ndarray,
    ridden_m: np.ndarray,
) -> dict[str, Any]:
    """Attach length and ridden fraction to every street feature.

    Args:
        network (dict): Street network FeatureCollection.
        street_lengths_m (np.ndarray): Length of each street.
        ridden_m (np.ndarray): Ridden meters of each street.

    Returns:
        dict: GeoJSON FeatureCollection of streets with length_m, ridden_m and ridden_fraction.
    """
    features: list[dict[str, Any]] = []
    for feature, total, ridden in zip(network["features"], street_lengths_m, ridden_m, strict=True):
        properties = dict(feature["properties"])
        properties["length_m"] = round(float(total), LENGTH_DECIMALS)
        properties["ridden_m"] = round(float(ridden), LENGTH_DECIMALS)
        properties["ridden_fraction"] = round(float(ridden / total), FRACTION_DECIMALS) if total > 0 else 0.0
        features.append({"type": "Feature", "properties": properties, "geometry": feature["geometry"]})
    return {"type": "FeatureCollection", "features": features}


def main() -> None:
    """Compute street coverage and write the summary and street status files.

    Side Effects:
        May fetch from Overpass and write STREET_NETWORK_FILE. Writes
        COVERAGE_SUMMARY_FILE and STREET_STATUS_FILE.
    """
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh-streets", action="store_true", help="refetch the street network from OSM")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format=LOGGING_FORMAT)

    city_boundary, city_network = load_street_network(COVERAGE_BOUNDARY_RELATION_ID, refresh=args.refresh_streets)
    exclusions, excluded_names = load_exclusions()
    boundary, network = apply_exclusions(city_boundary, city_network, exclusions)
    if excluded_names:
        logging.info("Cut out %s no-go areas: %s.", len(excluded_names), ", ".join(excluded_names))

    projection = LocalProjection.around(boundary)
    streets = [projection.project(shape(f["geometry"])) for f in network["features"]]

    rides = load_existing_geojson(GEOJSON_FILE)
    ride_lines, rides_used = build_ride_lines(rides.get("features", []), projection, COVERAGE_ACTIVITY_TYPES)
    logging.info("Matching %s activities (%s track chunks) against %s streets...", rides_used, len(ride_lines), len(streets))

    pieces = build_street_pieces(streets)
    ridden_m = compute_ridden_lengths(streets, pieces, ride_lines)
    street_lengths_m = np.array([street.length for street in streets])

    summary = build_summary(network, street_lengths_m, ridden_m, rides_used, excluded_names)
    save_json_data(summary, COVERAGE_SUMMARY_FILE)
    save_geojson(build_street_status(network, street_lengths_m, ridden_m), STREET_STATUS_FILE)

    logging.info(
        "%s: %.1f of %.1f miles ridden (%.2f%%).",
        COVERAGE_BOUNDARY_NAME,
        summary["ridden_miles"],
        summary["total_miles"],
        summary["percent_ridden"],
    )


if __name__ == "__main__":
    main()

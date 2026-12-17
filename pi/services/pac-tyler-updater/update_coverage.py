"""Compute what percent of the streets in each coverage tier have been ridden.

reads the Pac-Tyler rides GeoJSON and the hand-drawn tiers
(COVERAGE_TIERS_FILE, minus any no-go areas in COVERAGE_EXCLUSIONS_FILE),
matches rides against the cached OSM street network, and writes:

- COVERAGE_SUMMARY_FILE: totals, percent ridden and outline per tier
- STREET_STATUS_FILE: every street in any tier with how much of it has been ridden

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
    TIER_OUTLINE_DECIMALS,
    TIER_OUTLINE_TOLERANCE_DEG,
)
from shapely import set_precision
from shapely.geometry import mapping, shape
from shapely.geometry.base import BaseGeometry
from utils.file_utils import load_existing_geojson, save_geojson, save_json_data
from utils.street_coverage import (
    LocalProjection,
    StreetPieces,
    build_ride_lines,
    build_street_pieces,
    find_ridden_pieces,
    pieces_inside,
)
from utils.street_network import (
    Tier,
    clip_streets,
    load_exclusions,
    load_street_network,
    load_tiers,
)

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


def length_totals(total_m: float, ridden_m: float) -> dict[str, float]:
    """Build the miles/meters/percent block shared by tiers and highway types.

    Args:
        total_m (float): Total street length.
        ridden_m (float): Ridden street length.

    Returns:
        dict: total/ridden in meters and miles, plus percent_ridden.
    """
    return {
        "total_length_m": round(total_m, LENGTH_DECIMALS),
        "ridden_length_m": round(ridden_m, LENGTH_DECIMALS),
        "total_miles": round(total_m / METERS_PER_MILE, LENGTH_DECIMALS),
        "ridden_miles": round(ridden_m / METERS_PER_MILE, LENGTH_DECIMALS),
        "percent_ridden": percent(ridden_m, total_m),
    }


def outline_geometry(area: BaseGeometry) -> dict[str, Any]:
    """Simplify and round a tier's area so it's small enough to ship to the site.

    Args:
        area (BaseGeometry): Tier area in lon/lat.

    Returns:
        dict: GeoJSON geometry.
    """
    simplified = area.simplify(TIER_OUTLINE_TOLERANCE_DEG)
    return mapping(set_precision(simplified, 10 ** -TIER_OUTLINE_DECIMALS))


def summarize_tier(
    tier: Tier,
    projection: LocalProjection,
    pieces: StreetPieces,
    ridden: np.ndarray,
    piece_highways: np.ndarray,
) -> dict[str, Any]:
    """Total up one tier's streets.

    Args:
        tier (Tier): The tier.
        projection (LocalProjection): Projection the pieces are in.
        pieces (StreetPieces): Every street piece.
        ridden (np.ndarray): Ridden flag per piece.
        piece_highways (np.ndarray): OSM highway type per piece.

    Returns:
        dict: Tier number, name, length totals, per-highway-type breakdown and outline.
    """
    inside = pieces_inside(pieces, projection.project(tier.area))
    by_type: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0])
    for highway, length_m, was_ridden in zip(
        piece_highways[inside], pieces.lengths_m[inside], ridden[inside], strict=True
    ):
        by_type[highway][0] += length_m
        by_type[highway][1] += length_m if was_ridden else 0.0

    return {
        "tier": tier.number,
        "name": tier.name,
        **length_totals(float(pieces.lengths_m[inside].sum()), float(pieces.lengths_m[inside & ridden].sum())),
        "by_highway_type": {
            highway: length_totals(total, ridden_m)
            for highway, (total, ridden_m) in sorted(by_type.items(), key=lambda item: -item[1][0])
        },
        "outline": outline_geometry(tier.area),
    }


def build_street_status(features: list[dict[str, Any]], street_lengths_m: np.ndarray, ridden_m: np.ndarray) -> dict[str, Any]:
    """Attach length and ridden fraction to every street feature.

    Args:
        features (list): Street features in lon/lat.
        street_lengths_m (np.ndarray): Length of each street.
        ridden_m (np.ndarray): Ridden meters of each street.

    Returns:
        dict: GeoJSON FeatureCollection of streets with length_m, ridden_m and ridden_fraction.
    """
    out: list[dict[str, Any]] = []
    for feature, total, ridden in zip(features, street_lengths_m, ridden_m, strict=True):
        properties = dict(feature["properties"])
        properties["length_m"] = round(float(total), LENGTH_DECIMALS)
        properties["ridden_m"] = round(float(ridden), LENGTH_DECIMALS)
        properties["ridden_fraction"] = round(float(ridden / total), FRACTION_DECIMALS) if total > 0 else 0.0
        out.append({"type": "Feature", "properties": properties, "geometry": feature["geometry"]})
    return {"type": "FeatureCollection", "features": out}


def update_coverage(refresh_streets: bool = False) -> None:
    """Compute per-tier street coverage and write the summary and street status files.

    Side Effects:
        May fetch from Overpass and write STREET_NETWORK_FILE. Writes
        COVERAGE_SUMMARY_FILE and STREET_STATUS_FILE.
    """
    tiers = load_tiers()
    exclusions, excluded_names = load_exclusions()
    if excluded_names:
        logging.info("Cutting out %s no-go areas: %s.", len(excluded_names), ", ".join(excluded_names))
    # the outermost tier's area already includes every lower tier
    playable = tiers[-1].area if exclusions is None else tiers[-1].area.difference(exclusions)
    tiers = [t if exclusions is None else Tier(t.number, t.name, t.area.difference(exclusions)) for t in tiers]

    network = load_street_network(tiers[-1].area, refresh=refresh_streets)
    features = clip_streets(network["features"], playable)
    projection = LocalProjection.around(playable)
    streets = [projection.project(shape(f["geometry"])) for f in features]

    rides = load_existing_geojson(GEOJSON_FILE)
    ride_lines, rides_used = build_ride_lines(rides.get("features", []), projection, COVERAGE_ACTIVITY_TYPES)
    logging.info("Matching %s activities (%s track chunks) against %s streets...", rides_used, len(ride_lines), len(streets))

    pieces = build_street_pieces(streets)
    ridden = find_ridden_pieces(streets, pieces, ride_lines)
    piece_highways = np.array([f["properties"]["highway"] for f in features], dtype=object)[pieces.street_index]
    tier_summaries = [summarize_tier(t, projection, pieces, ridden, piece_highways) for t in tiers]

    summary = {
        "generated_at": datetime.now(UTC).isoformat(timespec=DATE_TIME_OUTPUT_TIMESPEC),
        "streets_fetched_at": network.get("fetched_at"),
        "excluded_areas": excluded_names,
        "settings": {
            "match_distance_m": COVERAGE_MATCH_DISTANCE_M,
            "piece_length_m": STREET_PIECE_LENGTH_M,
            "max_ride_segment_m": MAX_RIDE_SEGMENT_M,
            "max_alignment_angle_deg": MAX_ALIGNMENT_ANGLE_DEG,
            "activity_types": list(COVERAGE_ACTIVITY_TYPES),
            "highway_types": list(COUNTED_HIGHWAY_TYPES),
        },
        "activities_counted": rides_used,
        "tiers": tier_summaries,
    }
    save_json_data(summary, COVERAGE_SUMMARY_FILE)

    street_lengths_m = np.array([street.length for street in streets])
    ridden_per_street_m = np.bincount(
        pieces.street_index, weights=np.where(ridden, pieces.lengths_m, 0.0), minlength=len(streets)
    )
    save_geojson(build_street_status(features, street_lengths_m, ridden_per_street_m), STREET_STATUS_FILE)

    for tier in tier_summaries:
        logging.info(
            "Tier %s (%s): %.1f of %.1f miles ridden (%.2f%%).",
            tier["tier"], tier["name"], tier["ridden_miles"], tier["total_miles"], tier["percent_ridden"],
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh-streets", action="store_true", help="refetch the street network from OSM")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format=LOGGING_FORMAT)
    update_coverage(refresh_streets=args.refresh_streets)


if __name__ == "__main__":
    main()

"""Load the coverage tiers and the rideable street network inside them.

tiers and no-go areas are hand-drawn polygons in GeoJSON files in the repo
(COVERAGE_TIERS_FILE, COVERAGE_EXCLUSIONS_FILE). the street network is pulled
from the public Overpass API for the area around all tiers and cached in
STREET_NETWORK_FILE as a GeoJSON FeatureCollection: one [lon, lat] LineString
per OSM way, plus foreign members "area" (the polygon it was fetched for) and
"fetched_at". tiers and no-go areas are applied after loading, so redrawing
them only triggers a refetch when a tier grows past the cached area.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import requests
from config import (
    COORDINATE_DECIMALS,
    COUNTED_HIGHWAY_TYPES,
    COVERAGE_EXCLUSIONS_FILE,
    COVERAGE_TIERS_FILE,
    DATE_TIME_OUTPUT_TIMESPEC,
    EXCLUDED_ACCESS_VALUES,
    OVERPASS_HTTP_TIMEOUT_S,
    OVERPASS_QUERY_TIMEOUT_S,
    OVERPASS_URLS,
    OVERPASS_USER_AGENT,
    STREET_FETCH_MARGIN_DEG,
    STREET_NETWORK_FILE,
)
from shapely.geometry import LineString, mapping, shape
from shapely.geometry.base import BaseGeometry
from shapely.ops import unary_union
from shapely.validation import make_valid

from utils.file_utils import save_geojson

POLYGON_TYPES = ("Polygon", "MultiPolygon")


@dataclass(frozen=True)
class Tier:
    """One coverage tier.

    Attributes:
        number (int): Tier number, 1 is the innermost.
        name (str): Display name.
        area (BaseGeometry): What counts for this tier in lon/lat -- its own
            polygon plus every lower tier's.
    """

    number: int
    name: str
    area: BaseGeometry


def read_polygon_features(path: Path) -> list[tuple[dict[str, Any], BaseGeometry]]:
    """Read the polygon features from a hand-drawn GeoJSON file.

    non-polygon features (stray points or lines from geojson.io) are skipped
    with a warning.

    Args:
        path (Path): GeoJSON FeatureCollection file.

    Returns:
        list: (properties, valid lon/lat polygon) per polygon feature.

    Raises:
        RuntimeError: If the file can't be read or isn't GeoJSON.
    """
    try:
        with path.open("r", encoding="utf-8") as file_handle:
            features = json.load(file_handle).get("features", [])
    except (OSError, ValueError, AttributeError) as exc:
        raise RuntimeError(
            f"Couldn't read {path}: {exc}. It should be a GeoJSON FeatureCollection "
            "of polygons -- re-export it from geojson.io."
        ) from exc

    polygons = []
    for index, feature in enumerate(features):
        geometry = shape(feature["geometry"])
        if geometry.geom_type not in POLYGON_TYPES:
            logging.warning("Skipping feature #%s in %s: it's a %s, not a polygon.", index, path.name, geometry.geom_type)
            continue
        polygons.append((feature.get("properties") or {}, make_valid(geometry)))
    return polygons


def load_tiers(tiers_file: Path = COVERAGE_TIERS_FILE) -> list[Tier]:
    """Load the coverage tiers, innermost first.

    every feature needs a whole-number "tier" property and a "name". each tier
    automatically includes all lower tiers, so an outer tier only has to be
    drawn around its outer edge and small gaps against the inner tier don't
    matter.

    Args:
        tiers_file (Path): GeoJSON file of tier polygons.

    Returns:
        list: Tiers sorted by number.

    Raises:
        RuntimeError: If the file is missing, empty, or a feature has a bad or
            duplicate tier number.
    """
    if not tiers_file.exists():
        raise RuntimeError(
            f"No tiers file at {tiers_file}. Draw the tiers on geojson.io and save "
            "them there -- see the street coverage section of the updater README."
        )

    drawn: dict[int, tuple[str, BaseGeometry]] = {}
    for properties, polygon in read_polygon_features(tiers_file):
        number = properties.get("tier")
        if not isinstance(number, int) or number in drawn:
            raise RuntimeError(
                f"Tier polygon {properties.get('name')!r} in {tiers_file} has tier={number!r}. "
                "Every polygon needs its own whole-number tier property (1, 2, 3, ...)."
            )
        drawn[number] = (properties.get("name") or f"Tier {number}", polygon)

    if not drawn:
        raise RuntimeError(f"{tiers_file} has no tier polygons in it.")

    tiers = []
    area = None
    for number in sorted(drawn):
        name, polygon = drawn[number]
        area = polygon if area is None else unary_union([area, polygon])
        tiers.append(Tier(number=number, name=name, area=area))
    return tiers


def load_exclusions(exclusions_file: Path = COVERAGE_EXCLUSIONS_FILE) -> tuple[BaseGeometry | None, list[str]]:
    """Load the hand-drawn no-go areas that get cut out of every tier.

    Args:
        exclusions_file (Path): GeoJSON file of exclusion polygons, each with
            an optional "name" property.

    Returns:
        tuple: (union of all exclusion polygons in lon/lat, or None if there
            are none; list of their names).
    """
    if not exclusions_file.exists():
        logging.info("No exclusions file at %s, nothing cut out of the tiers.", exclusions_file)
        return None, []

    polygons = read_polygon_features(exclusions_file)
    if not polygons:
        return None, []
    names = [properties.get("name") or f"unnamed #{index}" for index, (properties, _) in enumerate(polygons)]
    return unary_union([polygon for _, polygon in polygons]), names


def run_overpass_query(query: str) -> dict[str, Any]:
    """Run an Overpass QL query, trying each public server until one answers.

    Args:
        query (str): Overpass QL query body.

    Returns:
        dict: Parsed Overpass response with an "elements" list.

    Raises:
        RuntimeError: If every server fails.
    """
    failures = []
    for url in OVERPASS_URLS:
        try:
            response = requests.post(
                url,
                data={"data": query},
                headers={"User-Agent": OVERPASS_USER_AGENT},
                timeout=OVERPASS_HTTP_TIMEOUT_S,
            )
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, ValueError) as exc:
            logging.warning("Overpass server %s failed: %s", url, exc)
            failures.append(f"{url}: {exc}")

    raise RuntimeError(
        "Every Overpass server failed (" + "; ".join(failures) + "). They "
        "rate-limit and are sometimes overloaded -- wait a few minutes and "
        "rerun. Nothing was written, so any existing cache is untouched."
    )


def way_geometry_to_line(element: dict[str, Any]) -> LineString:
    """Turn an Overpass way with inline geometry into a [lon, lat] LineString.

    Args:
        element (dict): Overpass element with a "geometry" list of {lat, lon}.

    Returns:
        LineString: The way's line in lon/lat.
    """
    return LineString([(point["lon"], point["lat"]) for point in element["geometry"]])


def fetch_area_for(region: BaseGeometry) -> BaseGeometry:
    """Get the polygon to fetch streets for: the region's convex hull plus a margin.

    a hull keeps the Overpass polygon short and simple, and the margin means
    small tier edits don't need a refetch.

    Args:
        region (BaseGeometry): Area that has to be covered, in lon/lat.

    Returns:
        BaseGeometry: Simple polygon in lon/lat.
    """
    return region.convex_hull.buffer(STREET_FETCH_MARGIN_DEG)


def build_street_query(area: BaseGeometry) -> str:
    """Build the Overpass query for rideable streets inside a polygon.

    Args:
        area (BaseGeometry): Simple polygon in lon/lat.

    Returns:
        str: Overpass QL query.
    """
    highway_pattern = "|".join(COUNTED_HIGHWAY_TYPES)
    access_pattern = "|".join(EXCLUDED_ACCESS_VALUES)
    poly = " ".join(f"{lat:.{COORDINATE_DECIMALS}f} {lon:.{COORDINATE_DECIMALS}f}" for lon, lat in area.exterior.coords)
    return (
        f"[out:json][timeout:{OVERPASS_QUERY_TIMEOUT_S}];"
        f'way["highway"~"^({highway_pattern})$"]'
        f'["access"!~"^({access_pattern})$"]'
        f'["bicycle"!~"^({access_pattern})$"]'
        '["area"!="yes"]'
        f'(poly:"{poly}");'
        "out geom;"
    )


def round_line_coords(line: LineString) -> list[list[float]]:
    """Round a line's coordinates so files stay small.

    Args:
        line (LineString): Line in lon/lat.

    Returns:
        list: [[lon, lat], ...] rounded to COORDINATE_DECIMALS.
    """
    return [[round(x, COORDINATE_DECIMALS), round(y, COORDINATE_DECIMALS)] for x, y in line.coords]


def line_parts_to_features(clipped: BaseGeometry, properties: dict[str, Any]) -> list[dict[str, Any]]:
    """Turn what's left of a clipped street into one LineString feature per part.

    clipping can leave a single line, several lines, stray points or nothing,
    so only real line parts are kept.

    Args:
        clipped (BaseGeometry): Result of clipping a street line.
        properties (dict): Properties to copy onto every part.

    Returns:
        list: Zero or more GeoJSON LineString features.
    """
    features = []
    for line in getattr(clipped, "geoms", [clipped]):
        if not isinstance(line, LineString) or line.is_empty:
            continue
        features.append({
            "type": "Feature",
            "properties": dict(properties),
            "geometry": {"type": "LineString", "coordinates": round_line_coords(line)},
        })
    return features


def clip_streets(features: list[dict[str, Any]], region: BaseGeometry) -> list[dict[str, Any]]:
    """Keep only the parts of streets inside a region.

    Args:
        features (list): Street LineString features in lon/lat.
        region (BaseGeometry): Area to keep, in lon/lat.

    Returns:
        list: New features for the in-region parts. Streets crossing the
            edge are cut there.
    """
    return [
        part
        for feature in features
        for part in line_parts_to_features(shape(feature["geometry"]).intersection(region), feature["properties"])
    ]


def fetch_street_network(area: BaseGeometry) -> dict[str, Any]:
    """Fetch rideable streets inside a polygon from Overpass.

    Args:
        area (BaseGeometry): Simple polygon in lon/lat.

    Returns:
        dict: GeoJSON FeatureCollection of streets, plus "area" and "fetched_at" members.
    """
    logging.info("Fetching streets from Overpass (can take a few minutes)...")
    ways = run_overpass_query(build_street_query(area)).get("elements", [])
    features = []
    for way in ways:
        tags = way.get("tags", {})
        properties = {"osm_id": way["id"], "name": tags.get("name"), "highway": tags.get("highway")}
        features.extend(line_parts_to_features(way_geometry_to_line(way).intersection(area), properties))
    logging.info("Got %s OSM ways, %s street features.", len(ways), len(features))

    return {
        "type": "FeatureCollection",
        "fetched_at": datetime.now(UTC).isoformat(timespec=DATE_TIME_OUTPUT_TIMESPEC),
        "area": mapping(area),
        "features": features,
    }


def load_street_network(
    region: BaseGeometry,
    refresh: bool = False,
    cache_file: Path = STREET_NETWORK_FILE,
) -> dict[str, Any]:
    """Load the cached street network, fetching it first if needed.

    refetches when asked to, when there's no cache, or when the cache doesn't
    cover the whole region (a tier was drawn bigger).

    Args:
        region (BaseGeometry): Area the streets have to cover, in lon/lat.
        refresh (bool): Force a fresh fetch from Overpass.
        cache_file (Path): Where the network is cached.

    Returns:
        dict: Street network FeatureCollection covering at least the region.

    Side Effects:
        Writes cache_file when it fetches.
    """
    network = None
    if cache_file.exists() and not refresh:
        with cache_file.open("r", encoding="utf-8") as file_handle:
            network = json.load(file_handle)

    if network is not None and "area" in network and shape(network["area"]).contains(region):
        logging.info("Using cached street network from %s (fetched %s).", cache_file, network.get("fetched_at"))
        return network

    network = fetch_street_network(fetch_area_for(region))
    save_geojson(network, cache_file)
    return network

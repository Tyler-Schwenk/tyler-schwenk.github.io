"""Fetch and cache the city boundary and rideable street network from OpenStreetMap.

the network is pulled from the public Overpass API once and cached as a GeoJSON
FeatureCollection in STREET_NETWORK_FILE. each feature is one street (an OSM way,
clipped to the boundary) as a [lon, lat] LineString. the boundary polygon rides
along as a foreign member called "boundary".

hand-drawn no-go areas (COVERAGE_EXCLUSIONS_FILE) are cut out after loading,
so the cache always holds the full city.
"""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import requests
from config import (
    COORDINATE_DECIMALS,
    COUNTED_HIGHWAY_TYPES,
    COVERAGE_EXCLUSIONS_FILE,
    DATE_TIME_OUTPUT_TIMESPEC,
    EXCLUDED_ACCESS_VALUES,
    OVERPASS_HTTP_TIMEOUT_S,
    OVERPASS_QUERY_TIMEOUT_S,
    OVERPASS_URL,
    OVERPASS_USER_AGENT,
    STREET_NETWORK_FILE,
)
from shapely.geometry import LineString, mapping, shape
from shapely.geometry.base import BaseGeometry
from shapely.ops import polygonize, unary_union
from shapely.validation import make_valid

from utils.file_utils import save_geojson

OUTER_ROLE = "outer"
INNER_ROLE = "inner"
POLYGON_TYPES = ("Polygon", "MultiPolygon")


def run_overpass_query(query: str) -> dict[str, Any]:
    """Run an Overpass QL query and return the parsed JSON response.

    Args:
        query (str): Overpass QL query body.

    Returns:
        dict: Parsed Overpass response with an "elements" list.

    Raises:
        RuntimeError: If the request fails or the response isn't JSON.
    """
    try:
        response = requests.post(
            OVERPASS_URL,
            data={"data": query},
            headers={"User-Agent": OVERPASS_USER_AGENT},
            timeout=OVERPASS_HTTP_TIMEOUT_S,
        )
        response.raise_for_status()
        return response.json()
    except (requests.RequestException, ValueError) as exc:
        raise RuntimeError(
            f"Overpass query to {OVERPASS_URL} failed: {exc}. The public server "
            "rate-limits and is sometimes overloaded -- wait a few minutes and "
            "rerun. Nothing was written, so any existing cache is untouched."
        ) from exc


def way_geometry_to_line(element: dict[str, Any]) -> LineString:
    """Turn an Overpass way/member with inline geometry into a [lon, lat] LineString.

    Args:
        element (dict): Overpass element with a "geometry" list of {lat, lon}.

    Returns:
        LineString: The way's line in lon/lat.
    """
    return LineString([(point["lon"], point["lat"]) for point in element["geometry"]])


def polygonize_lines(lines: list[LineString]) -> BaseGeometry:
    """Stitch boundary member ways into one (multi)polygon.

    Args:
        lines (list): Ring pieces that close up when joined end to end.

    Returns:
        BaseGeometry: Union of every closed ring found.
    """
    return unary_union(list(polygonize(unary_union(lines))))


def fetch_boundary(relation_id: int) -> BaseGeometry:
    """Fetch an OSM boundary relation and build its polygon.

    Args:
        relation_id (int): OSM relation ID of the boundary.

    Returns:
        BaseGeometry: Boundary (multi)polygon in lon/lat, with inner holes cut out.

    Raises:
        RuntimeError: If the relation has no usable outer ring.
    """
    query = f"[out:json][timeout:{OVERPASS_QUERY_TIMEOUT_S}];rel({relation_id});out geom;"
    elements = run_overpass_query(query).get("elements", [])
    members = [m for e in elements for m in e.get("members", []) if m.get("type") == "way"]

    outer = [way_geometry_to_line(m) for m in members if m.get("role") == OUTER_ROLE]
    inner = [way_geometry_to_line(m) for m in members if m.get("role") == INNER_ROLE]
    outer_polygon = polygonize_lines(outer)
    if outer_polygon.is_empty:
        raise RuntimeError(
            f"OSM relation {relation_id} has no closed outer ring. Check the "
            "relation on openstreetmap.org and COVERAGE_BOUNDARY_RELATION_ID in config.py."
        )

    if not inner:
        return outer_polygon
    return outer_polygon.difference(polygonize_lines(inner))


def build_street_query(relation_id: int) -> str:
    """Build the Overpass query for rideable streets inside a boundary relation.

    Args:
        relation_id (int): OSM relation ID of the boundary.

    Returns:
        str: Overpass QL query.
    """
    highway_pattern = "|".join(COUNTED_HIGHWAY_TYPES)
    access_pattern = "|".join(EXCLUDED_ACCESS_VALUES)
    return (
        f"[out:json][timeout:{OVERPASS_QUERY_TIMEOUT_S}];"
        f"rel({relation_id});map_to_area->.city;"
        f'way["highway"~"^({highway_pattern})$"]'
        f'["access"!~"^({access_pattern})$"]'
        f'["bicycle"!~"^({access_pattern})$"]'
        '["area"!="yes"]'
        "(area.city);"
        "out geom;"
    )


def round_line_coords(line: LineString) -> list[list[float]]:
    """Round a line's coordinates so the cached file stays small.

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


def clip_way_to_boundary(element: dict[str, Any], boundary: BaseGeometry) -> list[dict[str, Any]]:
    """Clip one OSM way to the boundary and return its in-bounds pieces as features.

    ways that cross the city line get cut there, so only the inside part counts.

    Args:
        element (dict): Overpass way with tags and inline geometry.
        boundary (BaseGeometry): Boundary polygon in lon/lat.

    Returns:
        list: Zero or more GeoJSON LineString features.
    """
    tags = element.get("tags", {})
    properties = {
        "osm_id": element["id"],
        "name": tags.get("name"),
        "highway": tags.get("highway"),
    }
    return line_parts_to_features(way_geometry_to_line(element).intersection(boundary), properties)


def load_exclusions(exclusions_file: Path = COVERAGE_EXCLUSIONS_FILE) -> tuple[BaseGeometry | None, list[str]]:
    """Load the hand-drawn no-go areas that get cut out of the boundary.

    the file is a GeoJSON FeatureCollection of Polygon/MultiPolygon features,
    e.g. drawn on geojson.io. each feature can have a "name" property. other
    geometry types are skipped with a warning.

    Args:
        exclusions_file (Path): GeoJSON file of exclusion polygons.

    Returns:
        tuple: (union of all exclusion polygons in lon/lat, or None if there
            are none; list of their names).

    Raises:
        RuntimeError: If the file exists but isn't valid GeoJSON.
    """
    if not exclusions_file.exists():
        logging.info("No exclusions file at %s, using the full boundary.", exclusions_file)
        return None, []

    try:
        with exclusions_file.open("r", encoding="utf-8") as file_handle:
            features = json.load(file_handle).get("features", [])
    except (OSError, ValueError, AttributeError) as exc:
        raise RuntimeError(
            f"Couldn't read exclusions file {exclusions_file}: {exc}. It should be a "
            "GeoJSON FeatureCollection of polygons -- re-export it from geojson.io."
        ) from exc

    polygons = []
    names = []
    for index, feature in enumerate(features):
        geometry = shape(feature["geometry"])
        if geometry.geom_type not in POLYGON_TYPES:
            logging.warning("Skipping exclusion #%s: it's a %s, not a polygon.", index, geometry.geom_type)
            continue
        polygons.append(make_valid(geometry))
        names.append((feature.get("properties") or {}).get("name") or f"unnamed #{index}")

    if not polygons:
        return None, []
    return unary_union(polygons), names


def apply_exclusions(
    boundary: BaseGeometry,
    network: dict[str, Any],
    exclusions: BaseGeometry | None,
) -> tuple[BaseGeometry, dict[str, Any]]:
    """Cut the no-go areas out of the boundary and its streets.

    done after the cache is loaded, so editing exclusions never needs a refetch.

    Args:
        boundary (BaseGeometry): Boundary polygon in lon/lat.
        network (dict): Street network FeatureCollection (not modified).
        exclusions (BaseGeometry | None): Areas to remove, or None for no change.

    Returns:
        tuple: (trimmed boundary, new network with streets clipped out of the exclusions).
    """
    if exclusions is None:
        return boundary, network

    features = [
        part
        for feature in network["features"]
        for part in line_parts_to_features(shape(feature["geometry"]).difference(exclusions), feature["properties"])
    ]
    trimmed = boundary.difference(exclusions)
    return trimmed, {**network, "boundary": mapping(trimmed), "features": features}


def fetch_street_network(relation_id: int) -> dict[str, Any]:
    """Fetch the boundary and its rideable streets from Overpass.

    Args:
        relation_id (int): OSM relation ID of the boundary.

    Returns:
        dict: GeoJSON FeatureCollection of streets, plus "boundary",
            "boundary_relation_id" and "fetched_at" members.
    """
    logging.info("Fetching boundary relation %s from Overpass...", relation_id)
    boundary = fetch_boundary(relation_id)

    logging.info("Fetching streets inside the boundary (can take a minute or two)...")
    ways = run_overpass_query(build_street_query(relation_id)).get("elements", [])
    features = [f for way in ways for f in clip_way_to_boundary(way, boundary)]
    logging.info("Got %s OSM ways, %s street features after clipping.", len(ways), len(features))

    return {
        "type": "FeatureCollection",
        "fetched_at": datetime.now(UTC).isoformat(timespec=DATE_TIME_OUTPUT_TIMESPEC),
        "boundary_relation_id": relation_id,
        "boundary": mapping(boundary),
        "features": features,
    }


def load_street_network(
    relation_id: int,
    refresh: bool = False,
    cache_file: Path = STREET_NETWORK_FILE,
) -> tuple[BaseGeometry, dict[str, Any]]:
    """Load the cached street network, fetching it first if needed.

    refetches when asked to, when there's no cache, or when the cache is for a
    different boundary relation.

    Args:
        relation_id (int): OSM relation ID of the boundary.
        refresh (bool): Force a fresh fetch from Overpass.
        cache_file (Path): Where the network is cached.

    Returns:
        tuple: (boundary geometry in lon/lat, street network FeatureCollection).

    Side Effects:
        Writes cache_file when it fetches.
    """
    network = None
    if cache_file.exists() and not refresh:
        with cache_file.open("r", encoding="utf-8") as file_handle:
            network = json.load(file_handle)

    if network is None or network.get("boundary_relation_id") != relation_id:
        network = fetch_street_network(relation_id)
        save_geojson(network, cache_file)
    else:
        logging.info("Using cached street network from %s (fetched %s).", cache_file, network.get("fetched_at"))

    return shape(network["boundary"]), network

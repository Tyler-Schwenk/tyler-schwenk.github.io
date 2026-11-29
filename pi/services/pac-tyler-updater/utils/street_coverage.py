"""Work out how much of a street network has been ridden.

every street is chopped into short pieces (about STREET_PIECE_LENGTH_M long),
and each piece belongs to whichever tiers its midpoint falls in.
a piece counts as ridden when a ride track passes within
COVERAGE_MATCH_DISTANCE_M of its midpoint while heading along the street
(within MAX_ALIGNMENT_ANGLE_DEG), so crossing a street at an intersection
doesn't count. riding it once is enough, either direction works, and a
half-ridden street gets half credit.

everything is done in a local flat projection (meters) centered on the
tiers. over a city-sized area the distortion is well under 1%, so there's
no need for pyproj.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np
import shapely
from config import (
    COVERAGE_MATCH_DISTANCE_M,
    DIRECTION_SAMPLE_M,
    EARTH_RADIUS_M,
    MAX_ALIGNMENT_ANGLE_DEG,
    MAX_RIDE_SEGMENT_M,
    RIDE_CHUNK_POINTS,
    STREET_PIECE_LENGTH_M,
)
from shapely.geometry import LineString
from shapely.geometry.base import BaseGeometry

MIN_LINE_POINTS = 2


@dataclass(frozen=True)
class LocalProjection:
    """Equirectangular lon/lat -> meters projection around an origin point.

    Attributes:
        origin_lon (float): Longitude that maps to x = 0.
        origin_lat (float): Latitude that maps to y = 0.
    """

    origin_lon: float
    origin_lat: float

    @classmethod
    def around(cls, geometry: BaseGeometry) -> LocalProjection:
        """Build a projection centered on a geometry's centroid.

        Args:
            geometry (BaseGeometry): Area of interest in lon/lat.

        Returns:
            LocalProjection: Projection centered there.
        """
        centroid = geometry.centroid
        return cls(origin_lon=centroid.x, origin_lat=centroid.y)

    def project_coords(self, coords: np.ndarray) -> np.ndarray:
        """Project an (N, 2) array of [lon, lat] to [x, y] meters.

        Args:
            coords (np.ndarray): Lon/lat pairs.

        Returns:
            np.ndarray: Same shape, in meters from the origin.
        """
        meters_per_degree = math.radians(1) * EARTH_RADIUS_M
        x = (coords[:, 0] - self.origin_lon) * meters_per_degree * math.cos(math.radians(self.origin_lat))
        y = (coords[:, 1] - self.origin_lat) * meters_per_degree
        return np.column_stack([x, y])

    def project(self, geometry: BaseGeometry) -> BaseGeometry:
        """Project a shapely geometry from lon/lat to meters.

        Args:
            geometry (BaseGeometry): Geometry in lon/lat.

        Returns:
            BaseGeometry: Same geometry in meters.
        """
        return shapely.transform(geometry, self.project_coords)


@dataclass
class StreetPieces:
    """Streets chopped into short pieces for coverage matching.

    Attributes:
        midpoints (np.ndarray): Shapely Point midpoint of each piece, in meters.
        lengths_m (np.ndarray): Length of each piece.
        street_index (np.ndarray): Which street each piece came from.
    """

    midpoints: np.ndarray
    lengths_m: np.ndarray
    street_index: np.ndarray


def build_street_pieces(streets: Sequence[LineString], piece_length_m: float = STREET_PIECE_LENGTH_M) -> StreetPieces:
    """Chop projected streets into roughly equal pieces.

    each street gets ceil(length / piece_length_m) pieces of equal length, so
    pieces add back up to the street's exact length.

    Args:
        streets (Sequence[LineString]): Street lines in meters.
        piece_length_m (float): Target piece length.

    Returns:
        StreetPieces: Midpoints, lengths and parent street of every piece.
    """
    street_array = np.asarray(streets, dtype=object)
    street_lengths = shapely.length(street_array)
    piece_counts = np.maximum(1, np.ceil(street_lengths / piece_length_m)).astype(int)
    street_index = np.repeat(np.arange(len(street_array)), piece_counts)

    # position of each piece within its street: 0, 1, 2, ... restarting per street
    piece_starts = np.repeat(np.cumsum(piece_counts) - piece_counts, piece_counts)
    position = np.arange(len(street_index)) - piece_starts
    lengths_m = street_lengths[street_index] / piece_counts[street_index]
    midpoint_offsets_m = (position + 0.5) * lengths_m

    midpoints = shapely.line_interpolate_point(street_array[street_index], midpoint_offsets_m)
    return StreetPieces(midpoints=midpoints, lengths_m=lengths_m, street_index=street_index)


def split_at_gaps(coords: np.ndarray, max_segment_m: float = MAX_RIDE_SEGMENT_M) -> list[np.ndarray]:
    """Split a projected track wherever two points are too far apart.

    a long straight jump between points is a gps dropout, not riding, and would
    otherwise give credit for every street it cuts across.

    Args:
        coords (np.ndarray): (N, 2) track in meters.
        max_segment_m (float): Longest gap that still counts as riding.

    Returns:
        list: Runs of consecutive points with at least MIN_LINE_POINTS each.
    """
    segment_lengths = np.hypot(*np.diff(coords, axis=0).T)
    break_after = np.flatnonzero(segment_lengths > max_segment_m) + 1
    runs = np.split(coords, break_after)
    return [run for run in runs if len(run) >= MIN_LINE_POINTS]


def chunk_track(coords: np.ndarray, chunk_points: int = RIDE_CHUNK_POINTS) -> list[LineString]:
    """Cut a track into short overlapping lines so spatial index boxes stay small.

    a whole ride as one line has a bounding box covering half the city, which
    makes the index useless. consecutive chunks share an endpoint so no
    segment is lost.

    Args:
        coords (np.ndarray): (N, 2) track in meters.
        chunk_points (int): Points per chunk.

    Returns:
        list: LineStrings covering the whole track.
    """
    step = chunk_points - 1
    return [
        LineString(coords[start:start + chunk_points])
        for start in range(0, len(coords) - 1, step)
    ]


def build_ride_lines(
    ride_features: Iterable[dict[str, Any]],
    projection: LocalProjection,
    activity_types: Sequence[str],
) -> tuple[list[LineString], int]:
    """Turn ride GeoJSON features into short projected track chunks.

    Args:
        ride_features (Iterable[dict]): Pac-Tyler GeoJSON features ([lon, lat] LineStrings).
        projection (LocalProjection): Projection to meters.
        activity_types (Sequence[str]): Activity types that earn coverage.

    Returns:
        tuple: (track chunks in meters, number of activity features used).
    """
    lines: list[LineString] = []
    used = 0
    for feature in ride_features:
        if feature.get("properties", {}).get("type") not in activity_types:
            continue
        coords = np.asarray(feature.get("geometry", {}).get("coordinates", []), dtype=float)
        if coords.ndim != 2 or len(coords) < MIN_LINE_POINTS:
            continue
        used += 1
        for run in split_at_gaps(projection.project_coords(coords)):
            lines.extend(chunk_track(run))
    return lines, used


def direction_near(lines: np.ndarray, points: np.ndarray, sample_m: float = DIRECTION_SAMPLE_M) -> np.ndarray:
    """Get each line's direction at the spot closest to the matching point.

    Args:
        lines (np.ndarray): Shapely LineStrings, one per point.
        points (np.ndarray): Shapely Points, one per line.
        sample_m (float): Distance either side of the closest spot to measure over.

    Returns:
        np.ndarray: (N, 2) direction vectors (not normalized).
    """
    offsets_m = shapely.line_locate_point(lines, points)
    before = shapely.get_coordinates(shapely.line_interpolate_point(lines, offsets_m - sample_m))
    after = shapely.get_coordinates(shapely.line_interpolate_point(lines, offsets_m + sample_m))
    return after - before


def is_aligned(
    first: np.ndarray,
    second: np.ndarray,
    max_angle_deg: float = MAX_ALIGNMENT_ANGLE_DEG,
) -> np.ndarray:
    """Check whether pairs of direction vectors point roughly the same way.

    either direction counts, so a street ridden "backwards" still matches.

    Args:
        first (np.ndarray): (N, 2) direction vectors.
        second (np.ndarray): (N, 2) direction vectors.
        max_angle_deg (float): Largest angle between them that still counts.

    Returns:
        np.ndarray: Boolean per pair. Zero-length vectors never align.
    """
    dot = np.abs(np.einsum("ij,ij->i", first, second))
    norms = np.hypot(*first.T) * np.hypot(*second.T)
    return dot >= np.cos(np.radians(max_angle_deg)) * norms * (norms > 0)


def find_ridden_pieces(
    streets: Sequence[LineString],
    pieces: StreetPieces,
    ride_lines: Sequence[LineString],
    match_distance_m: float = COVERAGE_MATCH_DISTANCE_M,
) -> np.ndarray:
    """Work out which street pieces have been ridden.

    Args:
        streets (Sequence[LineString]): Street lines in meters, as passed to build_street_pieces.
        pieces (StreetPieces): Chopped-up streets.
        ride_lines (Sequence[LineString]): Ride track chunks in meters.
        match_distance_m (float): How close a ride has to pass to count.

    Returns:
        np.ndarray: Boolean per piece, True when ridden.
    """
    ridden = np.zeros(len(pieces.lengths_m), dtype=bool)
    if not ride_lines:
        return ridden

    ride_array = np.asarray(ride_lines, dtype=object)
    street_array = np.asarray(streets, dtype=object)
    tree = shapely.STRtree(ride_array)
    piece_idx, ride_idx = tree.query(pieces.midpoints, predicate="dwithin", distance=match_distance_m)

    matched_points = pieces.midpoints[piece_idx]
    street_directions = direction_near(street_array[pieces.street_index[piece_idx]], matched_points)
    ride_directions = direction_near(ride_array[ride_idx], matched_points)
    ridden[piece_idx[is_aligned(street_directions, ride_directions)]] = True
    return ridden


def pieces_inside(pieces: StreetPieces, area: BaseGeometry) -> np.ndarray:
    """Check which street pieces have their midpoint inside an area.

    Args:
        pieces (StreetPieces): Chopped-up streets.
        area (BaseGeometry): Area in the same projection as the pieces (meters).

    Returns:
        np.ndarray: Boolean per piece.
    """
    coords = shapely.get_coordinates(pieces.midpoints)
    return shapely.contains_xy(area, coords[:, 0], coords[:, 1])

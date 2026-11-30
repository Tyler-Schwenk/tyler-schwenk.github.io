import { DISPLAY_MERGE_THRESHOLD_METERS, EARTH_RADIUS_METERS } from "./constants";
import { ActivityFeature, ActivityProperties, DisplayGeoJSONData, GeoJSONData, LineCoordinates } from "./types";

/**
 * Convert degrees to radians.
 *
 * @param value - Angle in degrees.
 * @returns Angle in radians.
 */
export const toRadians = (value: number): number => (value * Math.PI) / 180;

/**
 * Compute the haversine distance between two lon/lat points.
 *
 * @param start - Start coordinate in [lon, lat].
 * @param end - End coordinate in [lon, lat].
 * @returns Distance in meters.
 */
export const haversineMeters = (
  start: [number, number],
  end: [number, number]
): number => {
  const [startLon, startLat] = start;
  const [endLon, endLat] = end;
  const deltaLat = toRadians(endLat - startLat);
  const deltaLon = toRadians(endLon - startLon);
  const startLatRad = toRadians(startLat);
  const endLatRad = toRadians(endLat);

  const sinLat = Math.sin(deltaLat / 2);
  const sinLon = Math.sin(deltaLon / 2);
  const aValue =
    sinLat * sinLat +
    Math.cos(startLatRad) * Math.cos(endLatRad) * sinLon * sinLon;
  const cValue = 2 * Math.atan2(Math.sqrt(aValue), Math.sqrt(1 - aValue));
  return EARTH_RADIUS_METERS * cValue;
};

/**
 * Build a stable key for an activity feature.
 *
 * @param props - Activity properties.
 * @returns Stable activity key.
 */
export const buildActivityKey = (props: ActivityProperties): string => {
  if (props.activity_id !== undefined) {
    return `id:${props.activity_id}`;
  }

  return `meta:${props.name}|${props.date}|${props.distance}`;
};

/**
 * Merge adjacent line segments when the gap is within a display threshold.
 *
 * @param segments - Line segments to merge.
 * @returns Merged line segments.
 */
export const mergeSegmentsForDisplay = (
  segments: LineCoordinates[]
): LineCoordinates[] => {
  if (segments.length <= 1) {
    return segments;
  }

  const merged: LineCoordinates[] = [];
  let current = [...segments[0]];

  for (const segment of segments.slice(1)) {
    const lastPoint = current[current.length - 1];
    const nextPoint = segment[0];
    if (!lastPoint || !nextPoint) {
      merged.push(current);
      current = [...segment];
      continue;
    }

    const gapMeters = haversineMeters(lastPoint, nextPoint);
    if (gapMeters <= DISPLAY_MERGE_THRESHOLD_METERS) {
      current = current.concat(segment);
      continue;
    }

    merged.push(current);
    current = [...segment];
  }

  merged.push(current);
  return merged;
};

/**
 * Build a display-optimized GeoJSON collection by merging segments.
 *
 * @param data - Source GeoJSON data.
 * @returns Display-ready GeoJSON data.
 */
export const buildDisplayGeoJson = (data: GeoJSONData): DisplayGeoJSONData => {
  const grouped = new Map<string, LineCoordinates[]>();
  const propertiesByKey = new Map<string, ActivityProperties>();

  for (const feature of data.features) {
    if (feature.geometry.type !== "LineString") {
      continue;
    }

    const key = buildActivityKey(feature.properties);
    const existing = grouped.get(key) ?? [];
    existing.push(feature.geometry.coordinates);
    grouped.set(key, existing);
    if (!propertiesByKey.has(key)) {
      propertiesByKey.set(key, feature.properties);
    }
  }

  const displayFeatures: ActivityFeature[] = [];
  grouped.forEach((segments, key) => {
    const merged = mergeSegmentsForDisplay(segments);
    const properties = propertiesByKey.get(key);
    if (!properties) {
      return;
    }

    if (merged.length === 1) {
      displayFeatures.push({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: merged[0],
        },
        properties,
      });
      return;
    }

    displayFeatures.push({
      type: "Feature",
      geometry: {
        type: "MultiLineString",
        coordinates: merged,
      },
      properties,
    });
  });

  return {
    type: "FeatureCollection",
    features: displayFeatures,
  };
};

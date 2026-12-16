import { FILTER_MODE_ALL, FILTER_MODE_MONTH, FILTER_MODE_YEAR, GRANULARITY_DAILY, GRANULARITY_WEEKLY } from "./constants";

export type LineCoordinates = [number, number][];
export type MultiLineCoordinates = [number, number][][];

/**
 * GeoJSON Feature properties for one ride (strava ids are numbers, gpx ids are strings)
 */
export interface ActivityProperties {
  name: string;
  date: string;
  distance: number;
  type: string;
  activity_id?: number | string;
}

export interface LineStringGeometry {
  type: "LineString";
  coordinates: LineCoordinates;
}

export interface MultiLineStringGeometry {
  type: "MultiLineString";
  coordinates: MultiLineCoordinates;
}

export type ActivityGeometry = LineStringGeometry | MultiLineStringGeometry;

/**
 * GeoJSON Feature representing a single bike ride
 */
export interface ActivityFeature {
  type: "Feature";
  geometry: ActivityGeometry;
  properties: ActivityProperties;
}

/**
 * GeoJSON FeatureCollection of all activities
 */
export interface GeoJSONData {
  type: "FeatureCollection";
  features: ActivityFeature[];
}

export interface DisplayGeoJSONData {
  type: "FeatureCollection";
  features: ActivityFeature[];
}

export interface ActivityDatasetEntry {
  activity_id: string | null;
  name?: string;
  date: string;
  distance_m: number;
  distance_mi: number;
  type?: string;
}

export interface ActivityDataset {
  generated_at: string;
  activity_count: number;
  activities: ActivityDatasetEntry[];
}

export interface MonthlyDistancePoint {
  monthKey: string;
  label: string;
  miles: number;
}

export type FilterMode = typeof FILTER_MODE_ALL | typeof FILTER_MODE_YEAR | typeof FILTER_MODE_MONTH;
export type MonthGranularity = typeof GRANULARITY_DAILY | typeof GRANULARITY_WEEKLY;

/**
 * Statistics calculated from activity data.
 */
export interface RangeStats {
  totalMiles: number;
  activityCount: number;
  longestRide: number;
  averageMilesPerDay: number;
  startDate: string;
  endDate: string;
}

import { ACTIVITY_DATASET_URL, ACTIVITY_GEOJSON_URL } from "./constants";
import type { ActivityDataset, ActivityDatasetEntry, GeoJSONData } from "./types";

/**
 * Fetch the derived activity dataset the analytics chart and stats are built from.
 *
 * @returns Every activity in the dataset, or an empty list if it has none.
 * @throws Error if the request fails or the backend answers with an error.
 */
export async function fetchActivityDataset(): Promise<ActivityDatasetEntry[]> {
  const response = await fetch(ACTIVITY_DATASET_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch dataset: ${response.statusText}`);
  }

  const dataset: ActivityDataset = await response.json();
  return dataset.activities ?? [];
}

/**
 * Fetch the ride routes drawn on the map.
 *
 * @returns The routes as GeoJSON.
 * @throws Error if the request fails or the backend answers with an error.
 */
export async function fetchActivityGeoJson(): Promise<GeoJSONData> {
  const response = await fetch(ACTIVITY_GEOJSON_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch data: ${response.statusText}`);
  }

  return response.json();
}

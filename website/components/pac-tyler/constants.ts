import { API_BASE } from "@/lib/api";

export const EARTH_RADIUS_METERS = 6371000;
export const METERS_PER_KM = 1000;
export const METERS_PER_MILE = 1609.34;
export const DISPLAY_MERGE_THRESHOLD_KM = 2;
export const DISPLAY_MERGE_THRESHOLD_METERS =
  DISPLAY_MERGE_THRESHOLD_KM * METERS_PER_KM;
export const ACTIVITY_DATASET_URL = `${API_BASE}/pac-tyler/activities`;
export const ACTIVITY_GEOJSON_URL = `${API_BASE}/pac-tyler/geojson`;
// carto watermarks tiles fetched without a key. it's public on purpose: carto won't let
// tiles go through our own server, so the browser has to send it. free for us up to 5M
// requests a month; manage or restrict it at carto.com/basemaps/apikey (see PAC_TYLER_GUIDE.md)
export const CARTO_BASEMAP_KEY = "cb1_5g6a_1_0c412a861642a8ff8763f80a";
export const DARK_BASEMAP_TILE_URL = `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${CARTO_BASEMAP_KEY}`;
export const FILTER_MODE_ALL = "all";
export const FILTER_MODE_YEAR = "year";
export const FILTER_MODE_MONTH = "month";
export const GRANULARITY_DAILY = "daily";
export const GRANULARITY_WEEKLY = "weekly";
export const DAYS_PER_WEEK = 7;
export const DAY_INCREMENT = 1;
export const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
export const CHART_VIEWBOX_WIDTH = 1000;
export const CHART_VIEWBOX_HEIGHT = 320;
export const CHART_PADDING = 48;
export const CHART_POINT_RADIUS = 3;
export const CHART_STROKE_WIDTH = 2;
export const CHART_X_TICK_COUNT = 6;
export const CHART_Y_TICK_COUNT = 4;
export const CHART_MIN_RANGE_MILES = 1;
export const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
export const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;
export const MONTH_LABEL_INTERVAL = 1;
export const MONTH_INDEX_OFFSET = 1;
export const USER_LOCATION_DOT_COLOR = "#4A90D9";
export const USER_LOCATION_DOT_BORDER_COLOR = "#ffffff";
export const USER_LOCATION_DOT_RADIUS_PX = 8;
export const USER_LOCATION_DOT_OPACITY = 0.9;
export const TIER_OUTLINE_WEIGHT_PX = 2;
export const TIER_OUTLINE_DASH = "6 6";
export const TIER_OUTLINE_OPACITY = 0.8;

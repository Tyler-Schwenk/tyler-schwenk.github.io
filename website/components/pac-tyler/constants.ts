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
export const CHART_X_TICK_COUNT = 6;
// the y axis aims for about this many gridlines, then rounds to a friendly step
export const CHART_Y_TICK_TARGET = 5;
// friendly y axis steps within each power of ten: 1, 2, 2.5, 5 then 10, 20, 25, 50...
export const CHART_NICE_STEPS = [1, 2, 2.5, 5, 10];
export const CHART_MIN_AXIS_MILES = 1;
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
export const SPAN_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
export const MILES_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export const COUNT_FORMATTER = new Intl.NumberFormat("en-US");
// ride dates are strava's local wall clock with no offset, so they're shown in local time
export const ROUTE_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
// strava's type names that don't read as plain words. anything else is shown as is
export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  EBikeRide: "E-bike ride",
};

// the map's frame, shared by the map and its loading placeholder so nothing jumps on load
export const MAP_FRAME_CLASS =
  "h-[clamp(380px,68vh,760px)] w-full overflow-hidden rounded-xl border border-pac-line bg-pac-bg";

// downtown san diego, until the tier outlines load and the map frames the outermost one
export const MAP_CENTER: [number, number] = [32.7157, -117.1611];
export const MAP_INITIAL_ZOOM = 11;
export const MAP_MAX_ZOOM = 20;
// breathing room around the outermost tier when the map frames it
export const MAP_FIT_PADDING_PX = 24;
export const ROUTE_COLOR = "#e3b800";
export const ROUTE_WEIGHT_PX = 1.75;
export const ROUTE_OPACITY = 0.7;
// a hovered or clicked ride turns the blue of the logo's drop shadow
export const ROUTE_HIGHLIGHT_COLOR = "#0000ff";
export const ROUTE_HIGHLIGHT_WEIGHT_PX = 4;
export const ROUTE_HIGHLIGHT_OPACITY = 1;
export const USER_LOCATION_DOT_COLOR = "#4A90D9";
export const USER_LOCATION_DOT_BORDER_COLOR = "#ffffff";
export const USER_LOCATION_DOT_RADIUS_PX = 7;
export const USER_LOCATION_DOT_OPACITY = 0.9;
export const USER_LOCATION_ZOOM = 14;
export const TIER_OUTLINE_WEIGHT_PX = 1.5;
export const TIER_OUTLINE_DASH = "5 5";
export const TIER_OUTLINE_OPACITY = 0.85;

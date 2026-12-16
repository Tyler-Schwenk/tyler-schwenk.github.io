"""Centralized configuration for the Pac-Tyler data updater."""

import os
from pathlib import Path

# data dir is configurable so it can differ between local dev and the Pi
DATA_DIR = Path(os.getenv("PAC_TYLER_DATA_DIR", "/home/tyler/pac-tyler-data"))

GEOJSON_FILE = DATA_DIR / "cleaned_output.geojson"
DERIVED_ACTIVITY_JSON = DATA_DIR / "pac-tyler-activities.json"
TOKEN_FILE = DATA_DIR / "strava_token.json"

DOTENV_FILE = Path(__file__).resolve().parent / ".env"

OAUTH_PORT = 8080
REDIRECT_URI = f"http://localhost:{OAUTH_PORT}"

BATCH_SIZE = 5

# the phone drops GPSLogger .gpx files here over sftp
INBOX_DIR = DATA_DIR / "inbox"
PROCESSED_DIR = INBOX_DIR / "processed"
FAILED_DIR = INBOX_DIR / "failed"
# files modified more recently than this may still be mid-upload, so they wait for the next run
MIN_INBOX_FILE_AGE_S = 120
# ride dates are stored as local wall clock with no offset, like strava's start_date_local
LOCAL_TIMEZONE = "America/Los_Angeles"
GPX_ACTIVITY_TYPE = "Ride"
# strava-style names by local start hour: (hour it starts at, word), checked latest first.
# anything before the last one is a night ride.
RIDE_NAME_PERIODS = ((21, "Night"), (17, "Evening"), (14, "Afternoon"), (11, "Lunch"), (5, "Morning"))

SILENCE_TOKEN_WARNINGS_ENV_VAR = "SILENCE_TOKEN_WARNINGS"

# refresh the strava token this many seconds before it actually expires
TOKEN_REFRESH_BUFFER_SECONDS = 5 * 60

DATE_TIME_OUTPUT_TIMESPEC = "seconds"

MIN_COORDINATES_PER_FEATURE = 2
MIN_COORDINATE_DISTANCE_METERS = 0
MAX_COORDINATES_PER_FEATURE = 0

PAUSE_SPLIT_THRESHOLD_KM = 2.0

STRAVA_SCOPES = ["read_all", "activity:read_all"]
STRAVA_STREAM_TYPES = ["latlng"]
STRAVA_STREAM_RESOLUTION = "medium"

RATE_LIMIT_SLEEP_SECONDS = 15 * 60

MIN_LATITUDE = -90.0
MAX_LATITUDE = 90.0
MIN_LONGITUDE = -180.0
MAX_LONGITUDE = 180.0

JSON_INDENT = 4
METERS_PER_MILE = 1609.34

# --- street coverage (what % of the streets in each tier have been ridden) ---

# hand-drawn tier polygons and no-go areas (bases, ...) cut out of every tier.
# they live in the repo, not DATA_DIR, so they're versioned and deploy with a git pull.
COVERAGE_TIERS_FILE = Path(__file__).resolve().parent / "coverage-tiers.geojson"
COVERAGE_EXCLUSIONS_FILE = Path(__file__).resolve().parent / "coverage-exclusions.geojson"

# street network pulled from OSM for the area around all tiers, cached until a
# tier grows past it or --refresh-streets is passed
STREET_NETWORK_FILE = DATA_DIR / "san-diego-streets.geojson"
COVERAGE_SUMMARY_FILE = DATA_DIR / "pac-tyler-coverage.json"
STREET_STATUS_FILE = DATA_DIR / "pac-tyler-street-status.geojson"
# extra margin around the tiers when fetching streets (~1 km), so small tier
# edits don't need a refetch
STREET_FETCH_MARGIN_DEG = 0.01
# tier outlines in the summary are simplified to this tolerance (~10 m) to keep it small
TIER_OUTLINE_TOLERANCE_DEG = 0.0001
TIER_OUTLINE_DECIMALS = 5

# public Overpass servers, tried in order -- the main one often 502s under load
OVERPASS_URLS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
OVERPASS_USER_AGENT = "pac-tyler-street-coverage/1.0"
# server-side query budget, plus a bit of slack for the http read
OVERPASS_QUERY_TIMEOUT_S = 300
OVERPASS_HTTP_TIMEOUT_S = OVERPASS_QUERY_TIMEOUT_S + 60

# OSM highway types that count as rideable streets. freeways (motorway, trunk),
# service roads (alleys, driveways, parking aisles), tracks and paths don't count.
COUNTED_HIGHWAY_TYPES = (
    "primary",
    "primary_link",
    "secondary",
    "secondary_link",
    "tertiary",
    "tertiary_link",
    "unclassified",
    "residential",
    "living_street",
)
# streets tagged with these access/bicycle values can't legally be ridden, so they're dropped
EXCLUDED_ACCESS_VALUES = ("private", "no")

# only these activity types earn coverage -- runs and walks don't count
COVERAGE_ACTIVITY_TYPES = ("Ride", "EBikeRide")

# a street piece counts as ridden if a ride passes within this distance of it
COVERAGE_MATCH_DISTANCE_M = 20.0
# the ride also has to be heading along the street, within this angle, there. this
# stops riding *across* a street at an intersection from crediting ~40 m of it.
MAX_ALIGNMENT_ANGLE_DEG = 45.0
# direction at a point is measured over this distance either side of it
DIRECTION_SAMPLE_M = 5.0
# streets are chopped into pieces about this long, so partial rides get partial credit
STREET_PIECE_LENGTH_M = 10.0
# ride segments longer than this are gps gaps, not real riding, and are ignored
MAX_RIDE_SEGMENT_M = 150.0
# ride tracks are chunked into this many points so the spatial index stays tight
RIDE_CHUNK_POINTS = 50

# mean earth radius, for the local flat projection
EARTH_RADIUS_M = 6371008.8
COORDINATE_DECIMALS = 6
PERCENT_DECIMALS = 2

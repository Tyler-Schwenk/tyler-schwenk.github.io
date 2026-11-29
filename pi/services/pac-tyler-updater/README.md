# pac-tyler-updater

script that fetches new Strava activities and writes updated GeoJSON and
activity dataset files to disk. the website-backend FastAPI service then
serves those files to the frontend.

## status: paused (June 2026)

Strava restricted API access to premium members only in June 2026, so this
script no longer works for the free-tier account it was authenticated with.
The `pac-tyler-updater.timer` has been disabled on fart-pi — it's not running
daily anymore. Data on the site is frozen as of the last successful run
(activities through 2026-06-30).

Plan is to run `main.py` manually one last time when Tyler moves out of San
Diego, to capture the tail end of the challenge, then leave the project as a
static archive.

## how it works

1. loads saved Strava token from `TOKEN_FILE` (default: `/home/tyler/pac-tyler-data/strava_token.json`)
2. refreshes the token if its expired
3. fetches any activities newer than the most recent one in the existing GeoJSON
4. applies a lookback window (`RECENT_ACTIVITY_LOOKBACK_DAYS`) to catch late uploads
5. deduplicates by `activity_id`, splits GPS tracks at large gaps, normalizes coords
6. writes `cleaned_output.geojson` and `pac-tyler-activities.json` to `DATA_DIR`

the website-backend API serves those two files at:
- `GET /pac-tyler/geojson`
- `GET /pac-tyler/activities`

## first-time setup

### 1. create the data directory

```bash
mkdir -p /home/tyler/pac-tyler-data
```

### 2. seed the geojson (if you have existing data)

copy your existing `cleaned_output.geojson` into the data dir:
```bash
cp /path/to/old/cleaned_output.geojson /home/tyler/pac-tyler-data/
```

### 3. create a virtualenv and install deps

```bash
cd ~/tyler-schwenk.github.io/pi/services/pac-tyler-updater
python3 -m venv /home/tyler/pac-tyler-venv
/home/tyler/pac-tyler-venv/bin/pip install -r requirements.txt
```

### 4. create the .env file

```bash
cp .env.example .env
# edit .env and fill in CLIENT_ID and CLIENT_SECRET from your Strava app
```

`.env` contents:
```
CLIENT_ID=your_strava_client_id
CLIENT_SECRET=your_strava_client_secret
```

### 5. do the one-time browser auth

run this from a machine that has a browser (can be your dev machine or the Pi via X forwarding):
```bash
cd ~/tyler-schwenk.github.io/pi/services/pac-tyler-updater
/home/tyler/pac-tyler-venv/bin/python auth_setup.py
```

this opens Strava in the browser, captures the callback, and saves a token to
`/home/tyler/pac-tyler-data/strava_token.json`. after this, the Pi can run
headlessly forever (tokens auto-refresh).

### 6. test a manual run

```bash
/home/tyler/pac-tyler-venv/bin/python main.py
```

### 7. install the systemd timer

```bash
sudo cp pac-tyler-updater.service /etc/systemd/system/
sudo cp pac-tyler-updater.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pac-tyler-updater.timer
```

check status:
```bash
systemctl status pac-tyler-updater.timer
journalctl -u pac-tyler-updater.service -n 50
```

## configuration

all paths and tuning values are in `config.py`. override the data dir with
the `PAC_TYLER_DATA_DIR` environment variable if needed.

key env vars (in `.env`):
| variable | description |
|---|---|
| `CLIENT_ID` | Strava app client ID |
| `CLIENT_SECRET` | Strava app client secret |
| `PAC_TYLER_DATA_DIR` | override for data directory (optional) |
| `PAC_TYLER_LOOKBACK_DAYS` | days to look back from most recent activity (optional) |

## street coverage

`update_coverage.py` works out what percent of the City of San Diego's streets
have been ridden. it's run by hand for now -- it isn't on the timer and the
backend doesn't serve its output yet.

```bash
/home/tyler/pac-tyler-venv/bin/python update_coverage.py                    # cached streets
/home/tyler/pac-tyler-venv/bin/python update_coverage.py --refresh-streets  # refetch from OSM first
```

### what counts

- **boundary:** official city limits, OSM relation 253832 (`COVERAGE_BOUNDARY_RELATION_ID`),
  minus the no-go areas in `coverage-exclusions.geojson` (see below). streets
  crossing either line are clipped at it.
- **streets:** OSM ways with `highway` in `COUNTED_HIGHWAY_TYPES` -- primary,
  secondary, tertiary (plus their `_link` ramps), unclassified, residential,
  living_street. freeways (motorway, trunk), service roads (alleys, driveways,
  parking aisles), tracks and paths are out. ways tagged `access` or `bicycle`
  = private/no are out too.
- **activities:** only `Ride` and `EBikeRide` (`COVERAGE_ACTIVITY_TYPES`).
- **matching:** each street is chopped into ~10 m pieces. a piece is ridden
  once any ride passes within 20 m of its midpoint while heading along the
  street (within 45 degrees, either direction). the direction check keeps
  riding *across* a street at an intersection from crediting it. ride
  segments longer than 150 m are treated as gps gaps and ignored. streets get
  partial credit by the piece.
- OSM maps divided roads as two ways, one per side, so both sides count
  separately. with a 20 m match distance, a narrow median usually gets both
  sides credited in one pass.

all of these are constants in `config.py`.

### no-go areas

`coverage-exclusions.geojson` (next to this README, checked into the repo) is a
GeoJSON FeatureCollection of polygons cut out of the city limits -- bases,
the airport, anywhere that can't be ridden. drawing one big polygon over
everything outside a smaller area works too, if you want a tighter boundary.
if the file doesn't exist, the full city limits are used.

to edit it:

1. open geojson.io and load the current `coverage-exclusions.geojson`, plus
   `input/pac-tyler/san-diego-city-limits.geojson` as a guide (a gitignored
   reference export of the city limits -- just for drawing against, the
   script doesn't read it).
2. draw polygons with the polygon tool. give each one a `name` property --
   names show up in the run log and in `excluded_areas` in the summary.
3. delete the city limits feature, save as GeoJSON over
   `coverage-exclusions.geojson`, and rerun `update_coverage.py`. no
   `--refresh-streets` needed, exclusions are applied after the cache loads.

non-polygon features are skipped with a warning.

### files (in `DATA_DIR`)

| file | what |
|---|---|
| `san-diego-streets.geojson` | cached OSM street network: FeatureCollection of [lon, lat] LineStrings with `osm_id`, `name`, `highway`, plus foreign members `boundary` (polygon), `boundary_relation_id`, `fetched_at`. fetched from the public Overpass API on first run or `--refresh-streets` (~3 min, the server sometimes 502s -- just rerun) |
| `pac-tyler-coverage.json` | summary: `percent_ridden`, `total_miles`, `ridden_miles`, `total_length_m`, `ridden_length_m`, `street_count`, `activities_counted`, `by_highway_type` (miles + percent per type), the `settings` used, `generated_at`, `streets_fetched_at` |
| `pac-tyler-street-status.geojson` | every street with `length_m`, `ridden_m`, `ridden_fraction` (0-1), for drawing ridden/unridden streets on a map |

the matching itself takes a few seconds once the street cache exists.

## file structure

```
pac-tyler-updater/
├── config.py             centralized constants and path config
├── main.py               headless daily entry point
├── update_coverage.py    street coverage % for the city limits
├── auth_setup.py         one-time browser OAuth to bootstrap token
├── requirements.txt
├── pac-tyler-updater.service
├── pac-tyler-updater.timer
└── utils/
    ├── strava_client.py  strava API wrapper with refresh token support
    ├── file_utils.py     read/write GeoJSON and JSON
    ├── activity_dataset.py  build flat activity list for frontend charts
    ├── geojson_cleaner.py   normalize coords, types, dates
    ├── separate_pauses.py   split tracks at GPS pauses
    ├── street_network.py    fetch + cache city boundary and streets from OSM
    ├── street_coverage.py   match rides to street pieces
    └── oauth_server.py   one-shot HTTP server for OAuth callback
```

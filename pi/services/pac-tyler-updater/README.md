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

`update_coverage.py` works out what percent of the streets in each coverage
tier have been ridden. it's run by hand for now -- it isn't on the timer.

```bash
/home/tyler/pac-tyler-venv/bin/python update_coverage.py                    # cached streets
/home/tyler/pac-tyler-venv/bin/python update_coverage.py --refresh-streets  # refetch from OSM first
```

### tiers

`coverage-tiers.geojson` (next to this README, checked into the repo) holds
hand-drawn polygons, one per tier. each feature needs a whole-number `tier`
property (1 is the innermost) and a `name`:

| tier | name | covers |
|---|---|---|
| 1 | Central | downtown, Little Italy, Banker's Hill, Old Town, Mission Hills, Hillcrest, University Heights, Normal Heights, North Park, South Park, Golden Hill, Balboa Park |
| 2 | Coast & College | + City Heights, Kensington, Talmadge and the College Area out to SDSU (below I-8, above SR-94); PB to Bird Rock west of I-5, Mission Beach, OB, Point Loma to Cabrillo, Midway and the airport |
| 3 | Greater San Diego | + La Jolla, Clairemont, Bay Park, Linda Vista, Mission Valley, La Mesa, Lemon Grove, southeastern SD, National City (down to Chula Vista) and Coronado |

each tier automatically includes every lower tier, so an outer tier only has
to be drawn around its outer edge -- overlaps and small gaps against the
inner tier don't matter. a street piece counts toward every tier its
midpoint is in.

### what counts

- **streets:** OSM ways with `highway` in `COUNTED_HIGHWAY_TYPES` -- primary,
  secondary, tertiary (plus their `_link` ramps), unclassified, residential,
  living_street. freeways (motorway, trunk), service roads (alleys, driveways,
  parking aisles), tracks and paths are out. ways tagged `access` or `bicycle`
  = private/no are out too. streets crossing a tier edge are cut there.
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

`coverage-exclusions.geojson` (optional, next to this README) is a GeoJSON
FeatureCollection of polygons cut out of every tier -- bases, anywhere that
can't be ridden. each can have a `name`. if the file doesn't exist nothing is
cut out.

### editing tiers or no-go areas

1. open geojson.io and drag in `coverage-tiers.geojson` (or the exclusions file).
2. drag corners to reshape a tier, or draw a new polygon with the polygon
   tool. click a polygon to set its `tier` (a number, not text) and `name`.
3. save as GeoJSON over the same file, commit and push.
4. on fart-pi: `cd ~/tyler-schwenk.github.io && git pull`, then run
   `update_coverage.py` from this folder. the run log prints each tier's
   new total and percent, and the site picks it up immediately.

no `--refresh-streets` needed: streets are cached for the area around all
tiers plus ~1 km (`STREET_FETCH_MARGIN_DEG`), and the script refetches by
itself only when a tier grows past that. non-polygon features are skipped
with a warning.

### files (in `DATA_DIR`)

| file | what |
|---|---|
| `san-diego-streets.geojson` | cached OSM street network: FeatureCollection of [lon, lat] LineStrings with `osm_id`, `name`, `highway`, plus foreign members `area` (the polygon it was fetched for) and `fetched_at`. fetched from the public Overpass API (falls back through `OVERPASS_URLS` when one 502s, takes a few minutes) |
| `pac-tyler-coverage.json` | summary: `generated_at`, `streets_fetched_at`, `excluded_areas`, the `settings` used, `activities_counted`, and `tiers` -- per tier its `tier`, `name`, `percent_ridden`, `total_miles`, `ridden_miles`, `total_length_m`, `ridden_length_m`, `by_highway_type`, and `outline` (simplified GeoJSON polygon, for drawing on the map) |
| `pac-tyler-street-status.geojson` | every street in any tier with `length_m`, `ridden_m`, `ridden_fraction` (0-1) |

the matching itself takes about 10 seconds once the street cache exists.

## file structure

```
pac-tyler-updater/
├── config.py             centralized constants and path config
├── main.py               headless daily entry point
├── update_coverage.py    street coverage % per tier
├── coverage-tiers.geojson  hand-drawn coverage tiers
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
    ├── street_network.py    load tiers/no-go areas, fetch + cache streets from OSM
    ├── street_coverage.py   match rides to street pieces
    └── oauth_server.py   one-shot HTTP server for OAuth callback
```

# pac-tyler-updater

ingests rides into the two pac-tyler data files on fart-pi. the website-backend
FastAPI service serves those files to the frontend.

rides are recorded with GPSLogger on Tyler's android phone, which sends each
`.gpx` file over SFTP (on the tailnet) into an inbox on fart-pi. an hourly
systemd timer runs `main.py`, which merges anything new. rides through
2026-06-30 came from the strava api, which went paid-only in June 2026;
`main.py --strava` is kept for a one-off backfill of the July-November gap.

## how it works

1. lists `.gpx` files in `DATA_DIR/inbox/` that haven't been modified for
   `MIN_INBOX_FILE_AGE_S` (so a half-uploaded file waits for the next run)
2. parses each one (`utils/gpx_source.py`) into an activity:
   - `activity_id`: `gpx-<start time UTC>`, e.g. `gpx-20261214T170500Z`, so the
     same file dropped twice dedupes
   - `name`: the first note added on the ride with GPSLogger's annotate button
     (saved as a named waypoint). without one, strava-style from the local
     start hour ("Morning Ride", "Lunch Ride", ...), see `RIDE_NAME_PERIODS`
   - `date`: local wall clock (`LOCAL_TIMEZONE`) with no offset, same as the
     strava rides
   - `distance`: summed great-circle distance between points, meters
   - `type`: always `Ride` (GPSLogger doesn't record an activity type, so only
     log rides)
3. dedupes by `activity_id`, splits tracks at gaps over
   `PAUSE_SPLIT_THRESHOLD_KM`, normalizes coords
4. writes `cleaned_output.geojson` and `pac-tyler-activities.json` to `DATA_DIR`
5. moves each file to `inbox/processed/`, or to `inbox/failed/` if it couldn't
   be parsed (the log says why). to retry a failed file, move it back into the
   inbox

6. if anything new was added, recalculates street coverage
   (`update_coverage.py`, about 10 seconds with the street cache)

an empty inbox is a no-op, so the hourly run is cheap.

the website-backend API serves the files at:
- `GET /pac-tyler/geojson`
- `GET /pac-tyler/activities`

## setup on fart-pi

```bash
mkdir -p /home/tyler/pac-tyler-data/inbox
cd ~/tyler-schwenk.github.io/pi/services/pac-tyler-updater
python3 -m venv /home/tyler/pac-tyler-venv   # if it doesn't exist yet
/home/tyler/pac-tyler-venv/bin/pip install -r requirements.txt

sudo cp pac-tyler-updater.service pac-tyler-updater.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pac-tyler-updater.timer
```

run it by hand and read the log:
```bash
sudo systemctl start pac-tyler-updater.service
journalctl -u pac-tyler-updater.service -n 50
```

## phone: GPSLogger

GPSLogger (gpslogger.app, F-Droid or Play Store). Settings:

- **Logging details**: log to GPX on, new file creation "every time I start
  logging", so one file is one ride
- **Performance**: logging interval 1 s, a small distance filter (a few
  meters). loosen it if a long ride drains the battery too much
- **Auto send, email and upload > SFTP**: host `fart-pi.taila4ff35.ts.net`,
  port 22, user `tyler`, remote directory `/home/tyler/pac-tyler-data/inbox`,
  private key file from below. accept the host key when it asks
- **Auto send**: on, "when I stop logging"

the phone (`the-fairphone-gen` on the tailnet) needs Tailscale on, with always-on VPN
set in android so rides that end while it's off still upload. turn off battery
optimization for GPSLogger so long rides don't get killed.

### the phone's ssh key

the phone gets its own key, limited to sftp. on a laptop:

```bash
ssh-keygen -t ed25519 -f gpslogger-phone -C gpslogger-phone -N ""
```

if GPSLogger refuses the key, make an rsa one instead:
`ssh-keygen -t rsa -b 4096 -m PEM -f gpslogger-phone -C gpslogger-phone -N ""`.

add `gpslogger-phone.pub` to `~/.ssh/authorized_keys` on fart-pi with an sftp-only
prefix, all on one line:

```
restrict,command="/usr/lib/openssh/sftp-server -d /home/tyler/pac-tyler-data/inbox" ssh-ed25519 AAAA... gpslogger-phone
```

copy the private key `gpslogger-phone` to the phone and point GPSLogger at it,
then delete the laptop copies. to cut the phone off, delete that line.

if auto-send is broken, `scp` the file into the inbox by hand. same result.

## strava backfill (one-off)

rides between 2026-06-30 and the first GPSLogger ride only exist on strava.
pulling them needs a premium account (the free trial works) and a strava api
app (strava.com/settings/api):

1. put the app's `CLIENT_ID` and `CLIENT_SECRET` in `.env` next to `main.py`
2. run `auth_setup.py` on a machine with a browser. it saves a token to
   `DATA_DIR/strava_token.json`; copy that to fart-pi if it was done elsewhere
3. on fart-pi:
   ```bash
   /home/tyler/pac-tyler-venv/bin/python main.py --strava --after 2026-06-30 --before <first gpslogger ride date>
   ```

`--before` matters: any GPSLogger ride also uploaded to strava has a different
id there, so pulling past the first GPSLogger ride would add it twice. rides
already in the data (the overlap on 2026-06-30) dedupe by strava id.

## configuration

all paths and tuning values are in `config.py`. override the data dir with the
`PAC_TYLER_DATA_DIR` environment variable (handy for testing against a copy of
the data). `.env` only needs `CLIENT_ID` / `CLIENT_SECRET` for the strava
backfill.

## street coverage

`update_coverage.py` works out what percent of the streets in each coverage
tier have been ridden. `main.py` runs it after every run that adds rides; run it by
hand after editing tiers or no-go areas.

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
├── main.py               entry point: gpx inbox ingest, or --strava backfill
├── update_coverage.py    street coverage % per tier
├── coverage-tiers.geojson  hand-drawn coverage tiers
├── auth_setup.py         browser OAuth for the strava backfill token
├── requirements.txt
├── pac-tyler-updater.service
├── pac-tyler-updater.timer
└── utils/
    ├── gpx_source.py     read GPSLogger .gpx files from the inbox
    ├── strava_client.py  strava API wrapper, only for the backfill
    ├── file_utils.py     read/write GeoJSON and JSON
    ├── activity_dataset.py  build flat activity list for frontend charts
    ├── geojson_cleaner.py   normalize coords, types, dates
    ├── separate_pauses.py   split tracks at GPS pauses
    ├── street_network.py    load tiers/no-go areas, fetch + cache streets from OSM
    ├── street_coverage.py   match rides to street pieces
    └── oauth_server.py   one-shot HTTP server for OAuth callback
```

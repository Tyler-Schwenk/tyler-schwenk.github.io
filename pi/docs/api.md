# Website Backend API

Backend for tyler-schwenk.com: FastAPI on fart-pi, one SQLite file (`website_backend.db`),
media on the external SSD. Code: `pi/services/website-backend/app/`.

| | |
|---|---|
| Public base URL | `https://api.tyler-schwenk.com` (Cloudflare Tunnel to port 8000) |
| Home LAN | `http://192.168.1.116:8000` |
| Endpoint shapes | `GET /docs` (Swagger UI) and `GET /openapi.json`, always current |
| Liveness | `GET /health` returns `{status, version, timestamp}` |

This doc covers what the generated schema can't say: who's allowed to call what, rate limits,
upload rules, error formats, and the behavior behind each router. Request and response shapes
live in `/docs` only. Don't copy them back in here, they go stale.

## Auth model

Six kinds of credential. Every token below is a JWT signed with `JWT_SECRET`, sent as
`Authorization: Bearer <token>`, and valid for 30 days (`JWT_EXPIRATION_MINUTES`). Code:
`app/dependencies.py`, `app/routers/auth.py`.

| Credential | How you get it | Claims | Works on |
|---|---|---|---|
| Admin (Tyler) | `POST /auth/login`, form fields `username` (the email) and `password` | no `scope` | everything; on the DJ endpoints it's also Tyler's own DJ profile (the one linked to the admin account), and in the music library Tyler's membership |
| Kiln editor (Jude) | `POST /kiln/auth/login` | `scope: kiln`, `sub: kiln-editor:<username>` | the kiln journal's write endpoints, and reads that include private notes and photos |
| DJ | `POST /dj/guests/login`, or `POST /dj/guests/signup` | `scope: dj`, `sub: dj-guest:<id>` | their own profile, their own sets, live alerts while they're on air; only their own profile and setup until Tyler approves them (`require_dj_profile`) |
| Den member (the app) | `POST /den/login`, or `POST /den/signup` | `scope: member`, `sub: member:<id>` | their own account (`/den/me`), and everything a DJ's login does if they've a DJ account. Tyler's is his own DJ here, not the admin |
| Music library member | `POST /music/login` | `scope: music`, `sub: music:<id>` | the music library (`/music`) |
| Device token | a shared secret in the backend's `.env`, sent in a header (table below) | none | one machine-to-backend endpoint group each |

- There's one admin account and no registration or `/auth/me` endpoint. Make or reset it with
  `scripts/create_admin.py`.
- Admin-only endpoints (`require_admin`) answer a scoped token (kiln, dj, member, music) with `403`, and a
  missing, bad or expired one with `401`.
- Kiln editor, DJ, member and music tokens are checked against their login on every request. Removing
  a kiln login (`scripts/create_kiln_editor.py --remove`) or turning a DJ off (the DJ admin
  page, or `scripts/create_dj_guest.py --disable`) or a library member off (the library's Settings tab) kills their tokens straight away. Admin tokens are
  checked against the secret only. Changing or resetting
  a password only logs out den members (every other phone); the rest stay logged in.
- Public endpoints that show more to some logins (`is_admin`, `is_kiln_editor`) treat a bad
  or expired token as no token, so a stale login never breaks a public page. Hidden things
  (private galleries, videos, kiln notes and photos) answer `404`, not `403`, to anyone who
  can't see them, so they don't show they exist.
- Image and video file endpoints (`/galleries/photos/{id}/file`, `/videos/{id}/stream` and
  `/thumbnail`) apply the same rule: private items 404 unless the request carries the admin
  token. `<img>` and `<video>` tags can't send a token, so the admin can't preview a private
  item through a plain tag. Private kiln photos need a kiln token and are sent with
  `Cache-Control: private, no-store`.

### Device tokens

Compared in constant time. With the env var unset the endpoints answer `503`, with a wrong
token `401`.

| Header | Env var | Who sends it | Endpoints |
|---|---|---|---|
| `X-Kiosk-Token` | `KIOSK_TOKEN` | surfcam agent on displaytop | `/display-control/kiosk/*` |
| `X-Kiln-Token` | `KILN_TOKEN` | kiln logger on castpi | `POST /kiln/readings` |
| `X-Presence-Token` | `PRESENCE_TOKEN` | presence agent on fart-pi | `PUT /presence/agent` |
| `X-Monitor-Token` | `MONITOR_TOKEN` | monitor agent on each machine | `PUT /monitor/report` |

Generate each with `openssl rand -hex 32`; setup is in the matching service doc.

## Routers

One row per file in `app/routers/`. Every router is included in `app/main.py`.

| Router | Prefix | What it's for | Called by | Auth |
|---|---|---|---|---|
| `auth` | `/auth` | admin login | admin page (`lib/useAdminAuth.ts`) | none (rate limited) |
| `analytics` | `/analytics` | the site's own page view counts | every page (`components/analytics/PageViewTracker.tsx`), admin | beacon public (rate limited, any login token labels it), summary admin |
| `gallery` | `/galleries` | photo galleries and photos, thumbnails | gallery pages, garden, display kiosk, admin | reads public, writes admin |
| `videos` | `/videos` | video upload, ranged streaming, thumbnails | garden, video pages, admin | reads public, writes admin |
| `pac_tyler` | `/pac-tyler` | tracks, activity list and street coverage, written by the updater service | `/pac-tyler` page | none |
| `rsvp` | `/events/rsvp` | event RSVP form | events pages, admin | create public, list and delete admin |
| `public_square` | `/public-square` | anonymous forum | `/public-square` | post, comment and vote public, delete admin |
| `recipes` | `/recipes` | the kitchen: recipes, tags, photos | `/kitchen` | create and reads public, edits admin |
| `mallard` | `/mallard-count` | the external mallard counter's count (it sends no CORS headers), and when it last went up | display kiosk's mallard panel and takeover, console | none |
| `display_control` | `/display-control` | in-memory relay between the admin remote and the kiosk | admin page, surfcam agent | admin, and `X-Kiosk-Token` |
| `kiln` | `/kiln` | logger readings, live status, firings and curves | castpi logger, `/kiln` page | token for readings, reads public, raw readings admin |
| `kiln_journal` | `/kiln` | Jude's firing names, notes and photos, kiln login | `/kiln` page | reads public, writes kiln editor or admin |
| `entrance` | `/entrance` | plays the entrance song through the speaker agent | admin page | admin |
| `bluetooth` | `/bluetooth` | pairs phones with the big speakers through the bt speaker service | admin page | admin |
| `presence` | `/presence` | who's home, pushed by the presence agent | admin page, presence agent | admin, and `X-Presence-Token` |
| `fly_kills` | `/fly-kills` | the house fly kill counter | `/flies` | none (rate limited) |
| `dj` | `/dj` | on-air status, live relay, recorded sets, set covers | `opiumden.live`, admin, DJ booth, site-wide player | reads public, edits admin or DJ |
| `den_members` | `/den` | app accounts: sign-up, login, name, dancer, picture, becoming a DJ, deleting | the app; the site's reset page | signup, login and reset public, rest member |
| `den_push` | `/den/push` | which live alerts a phone wants | the app | public (a login ties the phone to its member) |
| `dj_guests` | `/dj/guests` | DJ sign-ups, approval, login, profile, links, photo, passwords, public pages, icecast's stream password check | DJ booth, join page, DJ pages, admin, icecast | signup, public pages and stream check public; profile DJ; approving admin |
| `dj_chat` | `/dj/chat` | live room chat | live room | read and send public, delete admin |
| `dj_room` | `/dj/room` | who's in the live room, room pictures | live room, admin | public, picture list and delete admin |
| `dj_moderation` | `/dj/reports`, `/dj/bans` | reports about messages and people, and bans | the app, admin | reporting public, rest admin |
| `dj_alerts` | `/dj/alerts` | "it's live" emails and pushes | live alerts page, admin, DJ booth | signup public, rest admin or DJ |
| `monitor` | `/monitor` | each machine's storage, memory, cpu, temperature | `/monitor`, display kiosk, monitor agents | reads public, report `X-Monitor-Token` |
| `library` | `/library` | "can I borrow this?" requests, emailed to Tyler | `/library` | public (rate limited) |
| `music` | `/music` | the music library: songs, their audio and art, tags, playlists and saved mixes | `/opium-den/library` | library member or admin; audio and art a `?key=` |
| `music_downloads` | `/music/downloads` | the queue of Spotify links to get | `/opium-den/library` | library member or admin |
| `music_members` | `/music` | library login, own password, and who has a login | `/opium-den/library` | login public, own password member, members admin |
| `dental` | `/dental` | Tyler's dental records (manifest, files, zip) and their share links | `/dental` | reads admin or `X-Dental-Share`, share links admin |

## Rate limits

Per client IP, via slowapi. Exceeding one gives `429` (body format under Errors). Limits sit
next to the routes as named constants (`*_RATE_LIMIT`) and are loose on purpose for a
low-traffic site. Tighten them only if abuse shows up.

| Endpoint | Limit |
|---|---|
| Any password login (`/auth/login`, `/kiln/auth/login`, `/dj/guests/login`, `/den/login`, `/music/login`, `PUT /dj/guests/me/password`, `PUT /music/me/password`), and the app account changes that take a password (`PUT /den/me/email` and `/password`, `POST /den/me/delete` and `/den/me/dj/delete`) | 5/minute (`LOGIN_RATE_LIMIT`, `app/rate_limit.py`) |
| `POST /dj/guests/signup` | 5/hour (`SIGNUP_RATE_LIMIT`), and at most 20 requests waiting at once (`429` past that) |
| `POST /dj/guests/password-reset` | 5/hour (`RESET_REQUEST_RATE_LIMIT`); its `/confirm` is a password login, 5/minute |
| `POST /den/signup`, `POST /den/me/dj` | 5/minute and 10/hour each |
| `POST /den/password-reset` | 5/hour; its `/confirm` is 5/minute |
| `PUT /den/me/photo` | 6/minute and 30/hour |
| `PUT /den/push` | 30/minute and 300/hour |
| `POST /dj/reports` | 5/minute and 20/hour |
| `POST /analytics/views` | 60/minute |
| `POST /public-square/posts` | 5/hour |
| `POST /public-square/posts/{id}/comments` | 20/hour |
| Votes on a post or comment | 60/minute |
| `POST /events/rsvp` | 5/minute and 30/hour |
| `POST /recipes` | 10/hour |
| `POST /recipes/{id}/photos` | 30/hour |
| `POST` and `DELETE /fly-kills/{killer}` | 60/minute and 1000/day, one shared bucket |
| `POST /dj/chat` | 8/minute and 120/hour |
| `POST /dj/room` (check-in) | 30/minute |
| `POST /dj/room/photos` | 6/minute and 30/hour |
| `POST /dj/alerts/signup` | 5/minute and 20/hour |
| `POST /library/borrow` | 3/minute and 10/hour |
| `GET /kiln/status`, `/kiln/firings`, `/kiln/firings/{id}/curve`, and the journal's public reads | 240/minute |
| `GET /monitor` | 60/minute |
| `GET /mallard-count` | 60/minute |
| `GET /dental`, `/dental/files/{id}`, `/dental/download` | 120/minute |

Nothing else is limited, including gallery and video reads.

### Client IP

"Per IP" (rate limits, and Public Square's vote dedup) means the visitor's own address.
Requests through the Cloudflare Tunnel all arrive from the cloudflared container, so for
those the address comes from the `CF-Connecting-IP` header, which Cloudflare sets itself.
Only requests from that container get the header believed: the backend looks up `TUNNEL_HOST`
(default `cloudflared-tunnel`, the container's name on the `website-backend_default` network)
and compares it to the request's source address, looking it up again at most every 5 s when
they don't match (the container gets a new address when it's recreated). Anything else, like
the LAN or the tailnet, is keyed on its own address, and a `CF-Connecting-IP` it sends is
ignored. Code: `app/rate_limit.py`.

## Errors

- Handled errors are `{"detail": "<what failed and what to do>"}` with the right status.
- `422` validation errors have `detail` as a list of `{loc, msg, type}` objects.
- `429` is slowapi's default body, `{"error": "Rate limit exceeded: <limit>"}`, with no
  `Retry-After` header (slowapi's header support is off). Clients that read `detail` won't
  find it here.
- Common statuses: `400` not an image or bad upload, `401` bad token, `403` wrong kind of
  token or not yours, `404` missing or hidden, `409` wrong state (stream off air, name
  taken), `413` upload over its size cap, `502` an upstream (mail server, mallard counter)
  can't be reached, `503` a feature that isn't configured or whose backing service is down.

## CORS

Allowed origins come from `CORS_ORIGINS` in the backend's `.env` (comma separated; in
production the tyler-schwenk.com domains, the GitHub Pages domain, and the localhost dev
ports), plus `DEN_SITE_URL` (`https://opiumden.live`) from `config.py`. Methods `GET POST PUT DELETE PATCH`, any headers, credentials allowed. A browser
request from another origin fails CORS; add the origin to `.env` and restart the container.

## Uploads

### Images

Galleries, recipes, kiln photos, set covers, DJ photos and live room pictures all go
through `app/image_utils.py`:

- Validity is checked by decoding the bytes, not by trusting `Content-Type` (some clients send
  `application/octet-stream` for HEIC). A file that doesn't decode is `400`.
- HEIC/HEIF (iPhone photos) is converted to JPEG, and EXIF rotation is baked into the
  pixels. Other web-safe formats (JPEG, PNG, WebP, GIF) are kept as they are. The stored
  file carries no EXIF.
- An image over 100 million pixels (`MAX_UPLOAD_PIXELS`) is `400`, checked from the header
  before any pixels are decoded.
- Thumbnails are made on upload, 400x400 max, aspect ratio kept, JPEG quality 85
  (`THUMBNAIL_*` in `app/config.py`). If making one fails, the photo is kept and the thumbnail
  path is null, and clients fall back to the full image.
- Size caps (`413` over them): recipe photos, kiln photos, set covers and DJ photos
  40 MB, live room pictures 15 MB. Gallery photo uploads have no byte cap, only the pixel cap.
- `?thumbnail=true` on a file endpoint returns the thumbnail. Set covers, DJ photos and
  room pictures are served `immutable` for a year, since ids are never reused and the site
  puts the id in the url (`?v=<id>`).
- Stored under `PHOTOS_DIR`, `RECIPE_PHOTOS_DIR`, `KILN_PHOTOS_DIR` and `DJ_SETS_DIR` (all on
  the SSD in production).

### Videos

`POST /videos` is a plain multipart upload, not chunked, and admin only. The file is
streamed to disk as `<slug>.<ext>` under `VIDEOS_DIR` (`/mnt/ssd/videos`). Allowed types:
mp4, webm, ogg and quicktime/mov (`400` for others, and for a duplicate slug). ffprobe fills
in width, height and duration, and ffmpeg makes a thumbnail one second in, both with a 30 s
timeout; if either fails the video is still saved, just without that metadata. ffmpeg has to
be in the container. `GET /videos/{id}/stream` supports `Range` (`206`) so browsers can seek.
A video that's private or missing is `404` on the metadata, stream and thumbnail endpoints
unless the admin token is sent, see Auth model.

A video can have a public cut: an edited copy saved next to it as `<slug>-public.<ext>`
(say `bugs-public.mp4` beside `bugs.mp4`), made by hand with ffmpeg on the Pi. Its metadata
then has `has_public_cut: true`. The stream sends the cut to anyone logged out and the full
file to any live login (admin, kiln editor, approved dj), which `<video>` tags pass as
`?token=<jwt>` since they can't send headers. A bad or expired token gets the cut. The
thumbnail and metadata (`duration` included) are the full video's. Deleting the video
deletes its cut too. `bugs` has one, with the smoking at 5:11-5:30 taken out.

## In-memory state

Display control, presence and monitor keep their state in memory only. They rely on uvicorn
running a single worker, and a backend restart empties them until the agents next report
(within 25 s for the surfcam agent, 30 s for the monitor agent). Don't add workers.

## Behavior notes by router

What each router does that its schema doesn't show. Anything not listed here is plain CRUD;
read `/docs`.

### Pac-Tyler

Data files are written by the `pac-tyler-updater` service into `PAC_TYLER_DATA_DIR` and served
as they are. `GET /pac-tyler/geojson` (all tracks), `/activities` (flat list for charts, no
coordinates) and `/coverage` (percent of streets ridden per hand-drawn tier, see
`pi/services/pac-tyler-updater/README.md`) answer `503` until the updater has run.

### Galleries

- `GET /galleries` sorts by `display_order` descending (higher first). `public_only` defaults
  true and only the admin can turn it off; without an admin token private galleries are left
  out either way. Photos inside a gallery sort by `display_order`, then `created_at`.
- A private gallery is `404` on every gallery and photo-metadata endpoint without an admin
  token. Deleting a gallery deletes its photo files.
- Galleries are addressed by id or `slug` (`/galleries/slug/{slug}`); slugs are unique.

### Public Square

- Anonymous. Votes are deduped per post or comment by `sha256(ip + IP_HASH_SALT)`; raw IPs
  are never stored. Voting the same direction again retracts the vote (`your_vote` 0), the
  opposite direction flips it.
- Comments are flat (they reply to a post, never to each other). Posts sort `top` (score, then
  newest) or `new`. `comment_count` is computed per request.
- Deleting is admin only and hard: a post goes with its comments and votes.

### Event RSVPs

Creating is public. `contact_value` is validated against `contact_type` (phone is 7 to 15
digits after stripping separators, email must look like one), else `422`. `friends_count` is
0 to 50.

### Recipes (the kitchen)

- Create is public with every field optional, as multipart. Max 12 photos per recipe and 20
  tags. A bare-domain `link` gets `https://` prepended.
- Tags are freeform and matched case-insensitively; an unknown one is created on the fly.
  `tags` on `PATCH` replaces the whole list. `GET /recipes?tags=a,b` needs a recipe to have
  all of them.
- The cover is whichever photo sorts first by `display_order`. There's no flag:
  `POST /recipes/{id}/photos/{photo_id}/thumbnail` gives the chosen photo a lower order than
  the rest. Editing, deleting and adding photos later are admin only.

### Mallard count

The backend polls `api.traderoutes.cards` every 10 s itself. `GET /mallard-count` answers
`{version, now_ms, count, celebration}` straight away, `502` if the counter's never been
reached since the backend started. With `?after=<version>` it long-polls: it answers as soon
as `version` differs from that (straight away if it already does), or after 25 s with nothing
new; `count` can be null there. `celebration` is the current or last rise, `{id, from_count,
to_count, quacks, start_ms, quack_interval_ms, end_ms}` (epoch ms, backend clock), or null;
`now_ms` is the backend's clock to line it up against. 60/minute per IP. See
`pi/docs/services/mallard-quacks.md`.

### Display control

A relay: the admin page queues key presses and the kiosk's surfcam agent long-polls for them,
and the agent pushes its key log and the admin page long-polls that (see
`pi/services/surfcam-agent/README.md`, "Remote control", and `website/docs/ADMIN.md`).

- Long-polls wait up to 25 s and then answer anyway, so callers just loop.
- A queued press is dropped if the agent hasn't collected it in 30 s, so an offline kiosk
  doesn't jump screens later. A press is 1 to 4 keys, applied in order as one change;
  unknown keys are `422`. The key names are in `app/schemas/display.py` and
  `website/docs/DISPLAY.md`.
- `GET /display-control/state?after=<revision>` waits until the revision *differs* (not just
  grows), so a page holding one from before a backend restart gets the new state at once.
  `online` means the agent checked in within 60 s.
- `GET /display-control/kiosk/commands?after=-1` answers at once with the current cursor and
  no commands, so presses from before the agent was listening aren't replayed. A cursor above
  the newest id means the backend restarted, and the agent gets everything queued since.
- `PUT /display-control/kiosk/log` takes the agent's whole key log (at most 1000 events), on
  every change and as a 25 s heartbeat.

### Kiln

Detail for the logger is in `pi/docs/services/kiln-logger.md`; the page is
`website/docs/KILN.md`.

- `POST /kiln/readings` is safe to retry: a reading that's already stored is skipped
  (`{stored, duplicates}`). The logger's Pi has no real-time clock, so each reading sends its
  age (`age_s`) and `recorded_at` is worked out on arrival. 1 to 500 readings per batch,
  `thermocouple_c` is null when the amp reports a fault.
- `GET /kiln/status` is the live readout. `online` means a reading in the last 60 s. The
  `rise_*_c_per_h` rates are null while offline or on a probe fault, and null when the data in
  the window covers under a third of it. `outdoor_forecast_c` is the 12-hour Open-Meteo
  average at `KILN_WEATHER_LATITUDE/LONGITUDE`, cached 30 minutes, null with no firing in
  progress or no successful fetch in 6 hours; a failed fetch never fails the request.
- `GET /kiln/firings/{id}/curve` averages readings into buckets to fit `max_points`
  (10 to 3000, default 1500). `bucket_s` is how much time each point covers, so a bigger jump
  between points is a hole in the data. A point's temperature is null when every reading in it
  had a fault. `GET /kiln/firings` takes `limit` 1 to 200, default 24.
- `GET /kiln/readings` is the raw list, admin only, `limit` up to 20000.
- Times without a timezone in a request are taken as UTC. Responses are UTC.

### Kiln journal

Jude's names, notes and photos on firings (code `app/routers/kiln_journal.py`, page behavior
in `website/docs/KILN.md#notes-and-photos`).

- Make or reset a login on fart-pi (asks for the password twice, usernames are lowercase),
  remove one with `--remove`:

  ```bash
  docker exec -it website-backend-api python scripts/create_kiln_editor.py --username jude
  docker exec -it website-backend-api python scripts/create_kiln_editor.py --username jude --remove
  ```

- A note is general (`noted_at` null) or pinned to a moment in the firing. Notes and photos
  are each public or private and start private. Without a kiln token, reads only return
  public items; with a kiln editor or admin token they return everything.
- `PATCH /kiln/firings/{id}` sets a firing's `name` (max 100) and `description` (max 5000),
  and can move its `started_at` and `ended_at`. Only fields sent change; null or blank clears
  the name or description, and the times can't be null. All of it is always public.
- Moving the times (`retime_firing` in `app/kiln_firings.py`) only changes which readings
  the firing covers, never the readings, so it can always be moved back. `peak_c`, `peak_at`
  and `last_reading_at` are redone from the readings in the new range. `422` if the start
  isn't before the finish, the finish is in the future, it would overlap the firing before or
  after, or there's no temperature reading in the range. `409` for `ended_at` on a firing
  that's still going.
- Notes: body max 5000, trimmed, not blank. Listed general first, then pinned by time.
  `noted_at: null` on `PATCH` makes a note general.
- Photos: HEIC and rotation handled like any image upload, stored in a `firing_<id>` folder
  under `KILN_PHOTOS_DIR`.

### Entrance song

All three endpoints (`/entrance/status`, `/start`, `/stop`) are admin only and talk to the
speaker agent on displaytop (`pi/docs/services/entrance-song.md`). `503` if the agent can't
be reached or the rendered wav is missing, `409` on start if another service has the speakers.
Starting while playing, and stopping while stopped, do nothing.

### Bluetooth speaker

All admin only, relayed to the bt speaker service on displaytop
(`pi/docs/services/bt-speaker.md`), each answering with the status
`{name, pairing, pairing_left_s, devices: [{address, name, connected}]}`:
`GET /bluetooth/status`, `POST /bluetooth/pairing` (open the 2 minute pairing window),
`DELETE /bluetooth/pairing`, `POST /bluetooth/devices/{address}/disconnect`,
`DELETE /bluetooth/devices/{address}` (forget). `address` is an uppercase MAC, else `422`.
`503` if the service can't be reached or bluez refused.

### Presence

`PUT /presence/agent` (up to 50 people, names to 50 characters) updates last-seen times; a null
`last_seen_ms` keeps what the backend already had. `GET /presence` (admin) marks someone `home`
if their phone answered within `away_after_ms` (90 minutes). `arrived_at_ms` is when it answered
after at least that long a silence while the agent was pushing. `agent_online` means the agent
pushed in the last 2 minutes; if not, the times are stale. `people` is empty until the first
push after a restart. See `pi/docs/services/presence-agent.md`.

### Analytics

`POST /analytics/views` takes `{visitor_id, path, referrer?, nickname?}` and answers `204`,
quietly dropping bot user agents. `GET /analytics/summary?days=&tz_offset_min=` is the admin
tab's numbers. How visitors, logins and known people work: `pi/docs/services/analytics.md`.

### Fly kills

`{killer}` is one of `jude`, `dax`, `tyler`, `joel` (`FlyKiller` in
`app/schemas/fly_kills.py`), else `422`. Each kill is a row; `DELETE` removes that person's
newest row (`409` if they have none). All three endpoints answer with the full tally.
`website/docs/FLIES.md`.

### Monitor

`PUT /monitor/report` replaces that machine's last report (keyed by `name`; up to 16 disks,
32 volumes per disk, names to 64 characters). `GET /monitor` lists every machine that has
reported since the backend started; `online` means it reported within 2 minutes, otherwise its
numbers are from its last report. `volumes[].kind` is `filesystem`, `swap`, `unmounted`,
`unallocated` (free space in an LVM volume group) or `unpartitioned`. For ext4,
`used_bytes + available_bytes` is a bit under `size_bytes` because ext4 reserves about 5%.
`cpu.usage_pct`, `cpu.per_core_pct`, `network` and `disk_io` cover the agent's last 30 s and
are null on its first report; those, `memory.cached_bytes`, `processes`, `os` and `kernel` are
optional, so older agents still fit. Each device in `GET /monitor` also has `history`: its
reports from the last 30 minutes, oldest first, as `{t_ms, cpu_pct, memory_used_bytes,
temperature_c, rx_bytes_per_s, tx_bytes_per_s}` (in memory, so a restart empties it). See
`pi/docs/services/monitor-agent.md`.

### Library

`POST /library/borrow` takes `{book_title, book_author, name, contact, note}` and emails it to
`LIBRARY_BORROW_EMAIL` as plain text; nothing's stored. The book comes from the page (the
shelf is built from `website/data/library.json`, which the backend doesn't have), so it's
just text. Every field but `note` is required, squashed onto one line, and can't be blank
(`422`); limits are 200 (title), 120 (author), 80 (name), 120 (contact) and 1000 (note,
line breaks kept). When `contact` looks like an email address it's set as `Reply-To`.
Answers `204` once the mail server's taken it, `503` when `SMTP_HOST`, `MAIL_FROM` or
`LIBRARY_BORROW_EMAIL` isn't set, and `502` when the mail server can't be reached or refuses it.

### Music library

Nothing here is public. Members and the admin can do everything but: deleting a song takes
whoever added it or the admin, a playlist is only its owner's to change, and deleting tags
and managing members is the admin's. Audio and art take `?key=` in the url instead of a
token (`media_key` from `GET /music/me`), which stops working when the member's turned off.

- `GET /music/songs` is the whole library in one go; the page does the filtering.
- `POST /music/songs` takes one file. `409` when we've already got the song, unless
  `on_duplicate` is `replace` (new file, same tags and playlists) or `keep` (both). The exact
  same file is always `409`. `400` when it isn't audio we can read.
- `PATCH /music/songs` tags many songs at once. Only the fields sent change, and `null`
  clears one.
- A playlist with `rules` is a saved mix: it has picks instead of songs.
- `POST /music/downloads` takes a Spotify playlist, album or song link (`422` for anything
  else, `409` if it's already waiting). `DELETE` cancels one that's going, after the song
  it's on, or clears a finished one.

See `pi/docs/services/music-library.md`.

### Dental records

Nothing here is public. The reads (`GET /dental`, `GET /dental/files/{record_id}`, with
`?download=true` for an attachment instead of inline, and `GET /dental/download`, a zip of
every file plus a `README.txt` summary) take either the admin token or a share link's token
in `X-Dental-Share`. Neither, or a share token that's unknown, revoked or expired, gets `401`.
`GET /dental` also says who's looking (`viewer`: admin, or the share link's label and expiry).
Records marked `private` in the manifest only reach the admin: a share link's `GET /dental`
leaves them out (and drops them from each visit's `records`), their file is `404`, and the
zip and its `README.txt` skip them.
The share links themselves (`GET`, `POST /dental/shares`, `DELETE /dental/shares/{id}`) are
admin only. `POST` returns the token once; only its sha256 is stored.

The records are files plus `records.json` in `DENTAL_DIR` (`/mnt/ssd/dental`, read only),
read fresh on every request. A missing or invalid manifest is `503` with what to fix; a
record whose file is missing is `404` on its own and left out of the zip. Files go out with
`Cache-Control: private, no-store`. See `pi/docs/services/dental-records.md`.

### Den app

What the phone app (`mobile/`, `mobile/docs/APP.md`) has of its own; everything else it
shows is the DJ stream endpoints below, same as the site. Code: `app/routers/den_members.py`,
`app/den_members.py`, `app/routers/den_push.py`, `app/den_push.py`.

**Member accounts** (`/den`, table `den_members`). Optional: listening and alerts work
without one. The backend only needs a login for the account itself; asking for one before chatting is
the app's rule, and the site's rooms stay open to anyone with a name.
- `POST /den/signup` (`{email, password, name, avatar}`, `201`) and `POST /den/login` (form,
  `username` and `password`) answer `{access_token, token_type, member}`. `member`
  (`DenMemberMe`) is `id`, `email`, `name`, `avatar`, `photo_id`, `owner_key`,
  `is_admin_member` and `dj`, their DJ account (the `/dj/guests/me` shape) or null.
- **One login for everything.** The username is a member's email, a DJ's handle or email, or
  Tyler's admin email. A DJ from the site gets a member the first time they log in here,
  with the same password. A sign-up with a DJ's email is `409`, never joined to it: DJ emails
  aren't checked, so only knowing the password joins the two. A member and their DJ
  account always have the same password, wherever it's changed or reset.
- `POST /den/refresh` swaps a login that still works for a fresh 30 day one (the app does it
  as it opens). Changing or resetting the password ends every other login (`logins_since`).
- `owner_key` is the key a member uses in the rooms and chat instead of one their phone makes
  up, so they're the same person on every device. It's worked out from their id.
- `PATCH /den/me` changes `name` and `avatar`. `PUT /den/me/photo` sets the picture they stand in
  the rooms as (a live room picture, max 15 MB, any time rather than only while someone's live)
  and `DELETE` goes back to their dancer.
- `PUT /den/me/email` and `/den/me/password` take `current_password` and change the DJ account's
  too. `POST /den/password-reset` takes `{login}`, always `204`, and emails a link to
  `opiumden.live/reset?reset=<token>`; `/confirm` sets the password and logs in. The token
  works like the DJs' (below) with a scope of its own. A DJ with no member yet gets the booth's link.
- `POST /den/me/dj` (`{name, handle, note}`) asks to DJ, like the site's sign-up but on the login
  they have. `409` if they already are one or the handle's taken.
- **Deleting.** `POST /den/me/dj/delete` and `POST /den/me/delete` take `current_password` and are for
  good. The first deletes the DJ account and the sets on its own stream, mp3s and all (sets they were
  only added to stay, without them). The second does that, then their messages, visits,
  pictures and account. `409` while they're on air.
- Tyler's own member can't change its email or password or be deleted from here (`409`).

**Push** (`/den/push`, tables `den_push_devices` and `den_push_follows`). A phone is known by its Expo
push token; no account needed.
- `PUT /den/push` with `{token, all_djs, dj_ids}` replaces what it wants. Sent logged in, it also ties
  the phone to that member, who gets a push when their DJ request is approved. `POST /den/push/off`
  forgets it.
- Sending is `POST /dj/alerts/send` (Live alerts below), through Expo's push service, which needs
  no key on the Pi. A phone Expo says is gone (`DeviceNotRegistered`) is dropped.

### DJ stream

butt on a DJ's laptop sends to icecast on fart-pi (Tyler to `/live`, each DJ to their
own mount). Several DJs can be on air at once, each in their own **live room**, named for
their mount without the slash (`live`, `tracepoint`). The backend watches icecast, records
each session into `dj_sets` (mp3s in `DJ_SETS_DIR`, named `<start time>_<room>.mp3`, the set's
`room` kept on its row), and relays each room's stream publicly. Every live endpoint below
takes the room it's about (`room`), and only works while that room's on air. Sets under 2 minutes are thrown away. All
times are naive UTC. Operations side: `pi/docs/services/dj-stream.md`; the page:
`website/docs/OPIUM_DEN.md`.

**Who can change a set.** The admin (any set) and a DJ (their own). A DJ gets `403`
on someone else's set.

**Several DJs on one set** (a b2b off one pair of decks). A set has its own `dj`, whose
stream it was on, and `co_djs`, the DJs added to it, in the order they were (the public
shape, empty for none; kept in `dj_set_co_djs`).
- `PUT /dj/sets/{id}/djs/{dj_id}` adds one, `DELETE` takes one off. Both answer with the
  set's `co_djs`, work while it's still recording, and change nothing if they're already
  on (or off) it.
- Adding is for whoever can change the set. `404` for a DJ who isn't approved and on, `409`
  for the set's own DJ or a set with no DJ. Taking off is for them too, and the added DJ
  can take themselves off; `403` for anyone else.
- An added DJ has the set on their public page and sees it when it's private, but can't
  change it. Live alerts are still the set's own DJ's, to their followers.

**Private sets.** A DJ can make one of their finished sets private (`PATCH /dj/sets/{id}`
with `{"is_private": true}`, `false` to undo). A set with no DJ can't be (`409`). A private
set is left out of `GET /dj/sets` and its DJs' public pages, and every read of it
(`GET /dj/sets/{id}`, `/audio`, `/waveform`, `/chat`, `/people`, `/image`) is `404`, as if
it didn't exist, unless the request comes from:
- one of its DJs (added ones too) or the admin, logged in (an optional `Authorization` header on those reads;
  a bad or expired token just means the public view), or
- `?key=<access_key>`, for an `<audio>` or `<img>` that can't send a login. `access_key` is
  an HMAC-SHA256 of the set's id with `JWT_SECRET` (`dj_set_access_key` in
  `app/models/dj.py`), so it can't be guessed and changes if the secret does. It's on a set
  (null when public) only in answers to its DJs or the admin.

`GET /dj/sets` with the DJ's login lists the public sets plus the private ones they played; with
the admin's, every set. A set still recording is live for everyone, so private only counts
once it ends. A private set's cover is sent `Cache-Control: private, no-store` so Cloudflare
never keeps it.

**Status and live relay.**
- `GET /dj/status` is refreshed every 3 s from icecast, so it's cheap to poll: `live` (anyone's
  on), `listeners` (every room together), and `streams`, one per live room, the earliest to go
  live first. Each has `room`; `started_at`, when butt connected; `listeners`; `set_id` and
  `image_id`, the set being recorded and its cover (null for the moment before it starts
  recording); `dj`, the DJ on air (Tyler's profile for `/live`), null without one; and
  `co_djs`, the DJs added to the set being recorded.
- `GET /dj/live?room=<room>&listener=<id>&name=<name>&avatar=<n>` (or `&photo=<id>` for a
  picture) is the endless `audio/mpeg` stream of that room's mount. Only for someone in that
  room, and the url is what brings them in: `listener` is the sha256 hex of the browser's chat
  `owner_key` (the site works it out, so the secret key never goes in a url), and `name` and
  `avatar`/`photo` are the name and look they picked. It checks them in as it starts and keeps
  them in while it plays (Live room people below). `403` with no listener, name or look, or
  when someone else has the name this set (the detail says which); `503` when the room's off
  air, when 25 people are already listening (across every room: it's the Pi's upload that's
  shared), or when icecast won't serve it.
  With `&at_s=<seconds>` it plays from that far into the set instead (seconds since the
  stream's `started_at`, the same clock as the live trace): the set's recording, read from
  there and kept up with as it grows, so the listener stays that far behind live
  (`app/dj_rewind.py`). It's sent a little faster than real time after a 10 s head start,
  not as fast as the tunnel allows. It ends once the set's over and the recording has been
  read to its end. It checks the listener in and counts toward the 25 the same way.
  `503` if the set hasn't started recording yet (its first few seconds).
- `GET /dj/live/trace?room=<room>` is that room's set's loudness so far, one 0 to 1 level a second, squeezed to
  at most 600 bars (`MAX_TRACE_BARS`) once the set is longer, so `interval_s` grows with it.
  Measured by a second ffmpeg on the stream (`app/dj_live_meter.py`), one per live room. Off
  air it's `{live: false, interval_s: 0, peaks: []}`.

**Recorded sets.**
- `GET /dj/sets` lists finished sets only, newest first (public ones only, unless logged in;
  see Private sets). `title` and `description` are null until set; without a title the site
  shows the date. Max 200 and 5000 characters, blank or null clears. Each set has
  `dj`, `co_djs`, `is_private` and `access_key`.
- `GET /dj/sets/{id}/audio` is the mp3 with `Range` support (`206`, `416` for a bad range).
- `GET /dj/sets/{id}/waveform` is about 1000 RMS peaks (`WAVEFORM_BUCKETS`), computed by
  ffmpeg when the set finishes and cached as `<set>.waveform.json` beside the mp3. A set
  without one computes it on first request, which takes a few seconds for a long set.
  `500` if ffmpeg can't read the mp3 (`app/dj_waveform.py`).
- Deleting a set removes its mp3, waveform and cover. Its chat stays in `dj_chat_messages`.
- `POST /dj/sets/{id}/trim` with `{start_s, end_s}` (seconds into the set as it is now) cuts
  it down to that part for good: the admin, or its own DJ (not one added to it). ffmpeg copies
  the kept part (`-c copy`, `app/dj_trim.py`) to a temp file that replaces the mp3, then
  `started_at` moves on by `start_s` and `ended_at` becomes the old start plus `end_s`, so its
  chat and people (matched by time, below) still line up and whatever was said in the cut
  parts drops out. `duration_s` and `size_bytes` follow, and the waveform's worked out again
  before it answers (a few seconds). One trim at a time. Answers with the set. `400` if
  `end_s` isn't after `start_s` or is past `duration_s`, if it keeps the whole set, or if
  it'd leave less than `MIN_SET_DURATION_S` (120 s); `403` not theirs, `404` no such finished
  set or its mp3's gone, `500` if ffmpeg fails (the set's left as it was).

**Replaying chat and people.** Messages and stays carry their live room, not their set. A set's
chat is every message sent in its room between its `started_at` and `ended_at` plus
`LISTENER_LAG_S` (8 s),
because listeners hear the stream a few seconds behind the decks. `offset_s` is the send time
less the set's start less that lag, kept between 0 and `duration_s`. `GET /dj/sets/{id}/people`
uses the `dj_room_visits` rows in its room overlapping the set, placed on the timeline the same
way. Rows from when there was one room have no room and count for any set, and sets from then
(no room) take every room's. A
stay's end is pushed 15 s past its last check-in (`ROOM_CHECK_IN_INTERVAL_S`). Someone who left
and came back, or changed name or look, has one stay each. Sets recorded before stays were
saved get one stay per person who chatted instead (names matched ignoring case).

**Set covers** (`PUT/GET/DELETE /dj/sets/{id}/image`). One per set, in `dj_set_images` (its own
table, since startup creates new tables but never adds columns), files in
`DJ_SETS_DIR/images/set_<id>/` with a thumbnail. Works while the set is still recording. Each
upload gets a new, never reused image id, which is why the site's `?v=<image_id>` urls can be
cached forever. `PUT` replaces any cover, old files and all. `DELETE` is `204` even with none.

**DJs** (`app/routers/dj_guests.py`, `app/dependencies.py`). Everyone who plays, in
`dj_guests`. Each streams to their own icecast mount, their handle, so the watcher knows
whose set it is from which mount is live and links the set in `dj_set_guests`. Tyler's
profile is the exception: it's linked to the admin account (`user_id`), he streams to
`/live`, which is credited to it, and it has no DJ login or stream password. How it's set
up end to end: `pi/docs/services/dj-stream.md#djs`.

- **Tyler's profile.** An admin token is a `DjActor` with `is_admin` and his profile as
  `guest`, so the `/dj/guests/me` endpoints work with the admin login (`403` until the
  profile's made with `scripts/create_dj_guest.py --admin`). `POST /me/stream-password` is
  `409` for it, `GET /dj/guests` (the admin's list) leaves it out, and `/me` has
  `is_admin_dj: true`.

- **Making an account.** `POST /dj/guests/signup` (public, `201` with `access_token` and
  `token_type`, like the login) with `name` (1 to 40, one
  line), `handle` (2 to 30, lowercase letters, digits and dashes, no dash at either end; it's
  lowercased), `email`, `password` (8 to 128) and an optional `note` (max 1000). The handle
  becomes their username and mount. `409` if the handle is someone's username or mount, or
  Tyler's (`live`). The row is made with `is_active` off and no `approved_at`, and
  `DJ_GUEST_REQUEST_EMAIL` gets an email about it when that's set.
- **Waiting on Tyler.** Until they're approved, their token opens `GET` and `PATCH /me`,
  `/me/setup`, `/me/password` and `/me/photo`; every other DJ endpoint is `403`.
  `tailscale_invite_url` and `stream_password` are null, they've no public page, and their
  photo is `404` without `?key=<photo_key>` (an hmac, in their own `/me` only). DJ tokens carry
  `iat`, and one older than the account it names is `401`: turning someone down deletes their
  row, and SQLite reuses its id for the next account.
- **Approving** (admin). `GET /dj/guests` lists everyone (`DjGuestAdminRead`: email, note,
  on or off, `approved_at`, `has_stream_password`, and the shared `tailscale_invite_url`),
  waiting requests first. `POST /dj/guests/{id}/approve` (no body) turns them on,
  sets `approved_at`, makes a stream password (32 hex characters), emails the DJ and pushes to
  any phone they're logged in to the app on; `409`
  if already approved. `DELETE /dj/guests/{id}` turns a waiting request down (deletes it);
  `409` for an approved DJ, whose sets point at them. `PATCH /dj/guests/{id}` sets
  `is_active` (`409` turning on a waiting request).
  `POST /dj/guests/{id}/password` gives them a new random login password and returns it once.
- **Logging in.** `POST /dj/guests/login`: username isn't case sensitive. `401` for a wrong
  handle or password (it doesn't say which), `403` if the login's been turned off. A waiting
  account logs in too.
- **Forgotten password.** `POST /dj/guests/password-reset` (public, `204`) with `login`
  (their handle, an `@` in front is fine, or their email; any case) emails a link to the
  booth with `?reset=<token>`. It answers `204` whether or not anyone matched, and only
  approved DJs who are on and have an email get one (never Tyler's own profile). Needs mail
  set up; otherwise it's logged and skipped. `POST /dj/guests/password-reset/confirm` with
  `token` and `new_password` (8 to 128) sets it and logs them in (`access_token` and
  `token_type`, like the login). `400` for a bad, expired or used link. The token is a JWT
  with its own scope (`dj-password-reset`), so it's never a login; it lasts an hour and
  carries a fingerprint of the password hash, so changing the password, this way or any
  other, spends it (`app/dj_password_reset.py`).
- **Their profile.** `/dj/guests/me` is the public shape plus `username`, `mount`, `email`,
  `links`, `stream_password` and `tailscale_invite_url` (the one reusable fart-pi invite every
  DJ gets, `DJ_GUEST_TAILSCALE_INVITE_URL` in the backend's `.env`; null while it isn't
  set or they're waiting), `is_waiting`, `setup_done`, `first_connected_at` and `photo_key`. `403` for the admin, who has no
  profile. `PATCH` changes only what's sent: name (max 40, not blank), bio (max 1000, line
  breaks kept), email (null clears), links (up to 6 `{label, url}`, label max 40, url max 500
  and made absolute like recipe links; an empty list clears).
- `POST /dj/guests/me/stream-password` makes them a new stream password (the old one stops
  working on butt's next connect).
- `PUT /dj/guests/me/setup` with `step` (`tailscale`, `sound` or `invite`) and `done` ticks one
  of the by-hand steps of their booth's setup checklist on or off.
- `PUT /dj/guests/me/password`: new password 8 to 128 characters, `403` if the current one is
  wrong. Tokens already issued keep working until they expire.
- `PUT /dj/guests/me/photo` replaces their photo (max 40 MB); the site shows it on their page
  and in place of a cover on their sets that have none. Every upload gets a new, never reused
  `photo_id`.
- **Public pages.** `GET /dj/guests/profiles` lists approved DJs who are on, by name.
  `GET /dj/guests/profiles/{handle}` is one DJ's page (`DjGuestProfile`: the public shape
  plus `links` and the finished public `sets` they played, their own or added to, newest first), still there once they're turned off;
  `404` for a waiting request or no such handle. The public shape (`DjGuestPublic`, also on
  sets and `/dj/status`) is `id`, `name`, `handle`, `bio`, `photo_id`.
- **Stream password check** (icecast's url auth). `POST /dj/guests/stream-auth`, form fields
  `mount` and `pass` (icecast also sends `action`, `user`, `ip`, `server`, `port`). Always
  `200`; it carries `icecast-auth-user: 1` only when the mount is an active DJ's and the
  password is their stream password. The first time it does sets their `first_connected_at`.
  Public on purpose: the passwords are random 128-bit
  values, so asking it is no better than guessing. `/live` never comes here.

**Live room chat** (`app/routers/dj_chat.py`). Each live room has its own. Anonymous like the
Public Square: a nickname, no account, no IP stored. The room polls `GET /dj/chat?room=<room>`
every 3 s and gets its latest 100 messages from the last 6 hours (`MAX_CHAT_MESSAGES`,
`CHAT_HISTORY_WINDOW`), readable off air too. Older ones are only reachable per set. Sending
(`POST /dj/chat`, with `room` in the body) only works while that room's live (`409` off air).
- Nickname and message are squashed onto one line and trimmed, then the nickname must be 1 to
  24 characters and the message 1 to 280.
- **One person per name per set.** `owner_key` is a random secret the browser makes once and
  keeps (16 to 128 characters). The first message under a name during a live session claims it
  for that key in `dj_chat_names` (session start time, lowercased name, sha256 of the key,
  never the key). Anyone else sending that name this session gets `403`. A session is the
  room's stream's `started_at`, so each live room holds its own names, the next set (or a butt
  reconnect) starts with every name free, and claims from sessions no longer on air are
  deleted along the way. If icecast gives no readable start
  time, names aren't checked at all, and that's logged as a warning.

**Live room people** (`app/routers/dj_room.py`, `app/dj_room.py`). Who's standing on each live
room's stage, only while its stream is live. Every request names its room (`?room=` on
`GET /dj/room`, `room` in the body of `POST /dj/room` and `/leave`); someone's in one room at a
time as far as the site goes, but each room's list is its own. A room's list is in memory
(on its stream, `LiveStream.people`), so a restart empties it until everyone's next check-in,
and it empties when its set ends. Each stay is also saved in `dj_room_visits` with its room
(and `dj_room_visit_photos` for people standing in as a picture).
- The room is keyed by the hashed `owner_key`, which is also the stream's listener id. Someone
  comes in either from the room's page (`POST /dj/room`, every 15 s while it's visible) or from
  their stream starting (`GET /dj/live`, from the name and look on its url), and stays in while
  either keeps going: the stream touches them as it starts and every 15 s while it sends audio
  (`keep_listener_in_room`, `LISTENER_TOUCH_INTERVAL_S`), saved to their stay like a check-in,
  so a locked phone or a minimized room stays on the stage. Anyone heard from neither way in
  40 s (`PRESENCE_TIMEOUT_S`) has stepped out. Max 100 people (`MAX_ROOM_PEOPLE`, `503` on a
  check-in past it; a stream that can't get someone into a full room still plays).
- Someone who stepped out is remembered for an hour (`FORGET_AFTER_S`): their stream starting
  again brings them back with the same name, and their character if it's still free (the
  lowest free one otherwise), as a new stay. Past that, or after a backend restart or a new
  set, the stream checks them in from its url again.
- A stream's check-in is more forgiving about the look than the page's, since there's no
  form in front of them: a character someone else has now gets them the lowest free one, and
  a removed picture a free character (the page's next check-in turns that away so they pick
  again). The name still has to be theirs this set.
- Avatar numbers are unique in the room. `0` to `11` are the twelve site characters
  (`DJ_ROOM_CHARACTER_COUNT`, matching `ROOM_CHARACTER_COUNT` in
  `website/components/opium-den/roomCharacters.ts`); someone can ask for a free one or get the
  lowest free one. Someone standing in as their own picture gets a number from 12 up so they
  don't use up a character. `photo_id` wins over `avatar` when both are sent. `403` if the
  character is someone else's or the picture was removed or isn't this browser's.
- Names are one per person in the room ignoring case, and a check-in also claims the name for
  the set like a first chat message, so `403` also covers a name used in this set's chat.
  Coming in or changing name or look starts a new stay.
- `POST /dj/room/leave` ends the stay in that room right away (sent when they stop being in,
  go to another room, or the page closes), `204` either way. They're still remembered, so a stream that's somehow still
  playing brings them back.
- Pictures (`POST /dj/room/photos`, only while someone's live, max 15 MB) belong to the browser's
  `owner_key`: only that browser can come in as one. Admin lists the latest 200 and deletes one:
  it drops off whoever's standing in as it (their next check-in gets `403`), out of every
  replay (those stays show their character number), and off the disk.

**Moderation** (`app/routers/dj_moderation.py`, `app/moderation.py`, `app/word_filter.py`). For the
site's rooms and the app's alike.
- **Who's who.** Chat messages, people in a room and stays carry `author_id`, 16 hex characters worked
  out from the hashed `owner_key`: the same for one browser or member everywhere, and no use for anything
  but telling them apart. The app blocks by it. Null on rows from before it was kept.
- **Blocked words.** A name or message with a slur in it (`app/assets/blocked_words.txt`, whole words,
  lookalike digits undone) is `422`. Swearing isn't on the list.
- **Reports.** `POST /dj/reports` (public) with `reason` (`harassment`, `hate`, `sexual`, `spam`, `other`), an
  optional `note` (max 500), and either `message_id` or `author_id` and `room`. It keeps its own copy of
  what was said and emails `DJ_GUEST_REQUEST_EMAIL` when that's set. `404` once the message or person's gone.
  `GET /dj/reports` (admin) lists the latest 200; `message_id` and `photo_id` are null once those are
  deleted. `DELETE /dj/reports/{id}` takes one off the list.
- **Bans.** `POST /dj/reports/{id}/ban` (admin) bans whoever it's about: `403` on chat, on coming into a room
  and on listening, and they're out of any room they're in. `409` for a message too old to tell.
  `GET /dj/bans` lists them, `DELETE /dj/bans/{id}` lets one back in. A ban is on the owner key, so it's one
  browser for someone without an account.

**Live alerts** (`app/routers/dj_alerts.py`, `app/mailer.py`, `app/den_push.py`). Emails saying the
stream is live, to `dj_alert_subscribers`, and the same alert as a push to phones with the app
(`den_push_devices`, Den app above). Setup: `pi/docs/services/dj-stream.md#live-alerts`.
- Signup (`POST /dj/alerts/signup`, `{email, dj_id}`) is immediate with no confirmation
  email, and always answers the same `202` whether the address is new or already there, so
  the form can't be used to check who's signed up. No `dj_id` means every DJ
  (`all_djs`); a `dj_id` (an approved DJ who's on, else `404`) means only that one, kept in
  `dj_alert_follows`. Signing up again only widens it: all wins, and another DJ is added to
  the ones they follow. The admin's list (`GET /dj/alerts/subscribers`) has `all_djs` and
  `followed_dj_ids`, and removes anyone who shouldn't be there. DJs only ever see the count
  (`GET /dj/alerts/audience`: `subscribers`, emails and phones together, and `phones`), never who.
- What an alert's about: the sender's own live set if they're on air, or for the admin when
  he isn't, the earliest set on air; with nobody on, the sender's own DJ profile. It goes to
  everyone on for all DJs plus that set's DJ's followers (the audience count is the same set),
  and its "Join the room" link is that set's live room (`opiumden.live/room?room=<room>`;
  the plain room page with nobody on).
- Nothing sends automatically. `POST /dj/alerts/send` (admin or DJ) sends to those
  phones, then emails those subscribers. A DJ can only send while their own set is recording and once per set
  (`dj_set_guests.alert_sent_at`, marked as the send starts and cleared if nothing
  went out).
- Subject is optional, max 120, one line; blank means "<name>'s live in the den", for the
  DJ it's about, or "Live in the den" when it's about nobody. A written subject's subject line is "Live now: <subject>" (the
  html heading and the set's title stay just the subject). Body is required, max 2000, line breaks kept. Each subscriber gets
  their own `multipart/alternative` copy (`app/dj_alert_email.py`) with `List-Unsubscribe` and
  `List-Unsubscribe-Post` headers. Sent one at a time over one connection, 0.6 s apart
  (`SEND_INTERVAL_S`), and the request waits for all of them.
- If the set it's about is recording, the subject and body first become its title and description (a blank
  subject leaves the title alone), whatever happens to the emails afterwards.
- The unsubscribe link goes to `opiumden.live/alerts?unsubscribe=<token>` and that page makes
  the `POST /dj/alerts/unsubscribe?token=` call, so a mail scanner opening the link doesn't
  unsubscribe anyone. The POST is `204` whether or not the token matched.
- Statuses: `409` with nobody signed up or a DJ who isn't on air or already sent one. If no phone
  got it either, `502` for a mail server that's unreachable or refuses the login and `503` when `SMTP_HOST` or
  `MAIL_FROM` is empty; once a phone has it, it counts as sent and every address is a failed one.
  The response has `sent` (emails and phones), `pushed` (phones), and lists `failed` addresses for the admin only (a DJ gets
  `failed_count`).

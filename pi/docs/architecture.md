# Architecture Plan

**Status**: Phase 1 deployed and operational - Website Backend (gallery + forum + pac-tyler), Beszel, Cloudflare Tunnel all running; Pac-Tyler updater pending first-time setup

## Overview

System architecture for fart-pi multi-service home server.

## Current State

**What exists now:**
- Raspberry Pi 5 (fart-pi) running Raspberry Pi OS
- Docker and Docker Compose installed on Pi
- Repository pushed to GitHub: https://github.com/Tyler-Schwenk/tyler-schwenk.github.io
- Repository cloned to Pi: ~/tyler-schwenk.github.io/pi
- External SSD connected to Pi via USB

**Deployed Services:**
1. **Website Backend** - FastAPI backend for tyler-schwenk.com
   - Status: Running and operational
   - Access (home LAN): http://192.168.1.116:8000
   - Public Access: https://api.tyler-schwenk.com
   - API Documentation: http://192.168.1.116:8000/docs or https://api.tyler-schwenk.com/docs
   - Health Check: http://192.168.1.116:8000/health or https://api.tyler-schwenk.com/health
   - Database: SQLite at /app/data/website_backend.db (host: /mnt/ssd/db/website_backend.db)
   - Features:
     - **Photo Galleries**: 13 albums (250+ photos), display_order sorting, admin panel management
     - **Video Hosting**: Upload, streaming, thumbnail generation with ffmpeg
     - **Public Square**: Anonymous forum — posts, comments, upvote/downvote, no login required (see `pi/docs/api.md`)
     - **Admin Panel**: `https://tyler-schwenk.com/admin` — gallery/photo/video management UI, Public Square moderation (hard delete posts/comments), and the display kiosk remote
     - JWT authentication (bcrypt password hashing, 30-day token expiry) — single admin account, not used by Public Square
   - Photo Storage: /mnt/ssd/public-gallery
   - Video Storage: /mnt/ssd/videos
   - Music library: /mnt/ssd/music (see `services/music-library.md`)

2. **Beszel** - System monitoring and health tracking
   - Status: Running and operational
   - Dashboard: http://192.168.1.116:8090 (home LAN)
   - Hub + Agent architecture
   - Monitoring: CPU, RAM, disk, temperature, network, Docker containers
   - Resource usage: <1% CPU, ~50MB RAM

3. **Cloudflare Tunnel** - Public API access
   - Status: Running with named tunnel
   - Domain: api.tyler-schwenk.com
   - Tunnel Name: fart-pi-tunnel
   - Target: website-backend-api:8000

4. **Pac-Tyler Updater** - Hourly ingest of GPSLogger rides from `/home/tyler/pac-tyler-data/inbox/`
   - Service: `pi/services/pac-tyler-updater/` (systemd timer, see its README)
   - Rides arrive from Tyler's phone over SFTP on the tailnet
   - Output: `/home/tyler/pac-tyler-data/cleaned_output.geojson` and `pac-tyler-activities.json`
   - Data served by website-backend at `/pac-tyler/geojson` and `/pac-tyler/activities`
   - Logs: `journalctl -u pac-tyler-updater.service`

**Ready to deploy (Phase 2):**
5. **Immich** - Photo and video management
   - Status: Configured, ready to deploy
   - Port: 2283
   - Access: http://192.168.1.116:2283 (home LAN)
   - Features: Mobile backup, face recognition, object detection, albums
   - Storage: /mnt/ssd/photos
   - Components: Server, microservices, ML, Redis, PostgreSQL
   - Setup guide: docs/FORTYLER/immich-setup.md

**Later additions (Phase 3+):**
- Samba (local file sharing)
- Off-site backups

## Hardware Setup

- **Pi**: Raspberry Pi 5 (8GB RAM)
- **Storage**: External SSD via USB (for large media files)
- **Network**: Dual connectivity (Ethernet + WiFi)

## Display Kiosk (displaytop)

A separate machine (displaytop, a Surface Laptop 3; not part of fart-pi) drives two
always-on screens powered off the home solar battery setup: its own screen (always open,
on top) and an external monitor underneath. Each screen runs a kiosk browser pointed at
`https://tyler-schwenk.com/display`, a page on the main website that rotates through
panels (photos, mallard count, live surf cams on the external monitor, more planned). See
[`pi/docs/services/display-kiosk.md`](services/display-kiosk.md) for hardware, kiosk
software setup, and update workflow, and
[`website/docs/DISPLAY.md`](../../website/docs/DISPLAY.md) for the page's panel
architecture.

## Services

### Phase 1: Core Infrastructure (DEPLOYED)

**Website Backend API**
- Unified backend for tyler-schwenk.com
- FastAPI (Python) with single SQLite database
- User auth: JWT, bcrypt password hashing, 30-day token expiry
- **Features:**
  - **Photo Galleries**: 13 albums, 250+ photos, display_order sorting, automatic thumbnails (operational)
  - **Video Hosting**: Upload, streaming, automatic thumbnail generation (operational)
  - **Public Square**: Anonymous forum — posts, comments, upvote/downvote (operational)
  - **The Kitchen (Recipes)**: Public, rate-limited recipe submission (name/description/tags/photos, all optional) with search/tag-filter/random browsing; admin-only edit/delete (see `pi/docs/api.md`)
  - **Fly Kills**: The house fly kill counter on `/flies`, one `fly_kills` row per kill, no login, rate limited per IP
  - **Dental Records**: Tyler's dental records at `/dental`, private: admin login or an expiring share link. Files and manifest on the SSD, never in git (see `pi/docs/services/dental-records.md`)
  - **DJ Stream**: Live DJ stream relayed from icecast (`dj-stream` service) at `/dj/live`, each session recorded to `/mnt/ssd/dj-sets` as a `dj_sets` row, shown in the Opium Den's live section (see `pi/docs/services/dj-stream.md`)
  - **Admin Panel**: `https://tyler-schwenk.com/admin` — gallery/photo/video management UI, Public Square moderation, and the display kiosk remote (relayed through `/display-control`, in memory, no database)
- Frontend: GitHub Pages (hosted separately at tyler-schwenk.com)
- Access:
  - Private: http://192.168.1.116:8000 (home LAN) or http://localhost:8000 (on Pi)
  - Public: https://api.tyler-schwenk.com
- Port: 8000
- Database: website_backend.db with tables for users, galleries, gallery_photos, videos, posts, comments, post_votes, comment_votes, event_rsvps, recipes, tags, recipe_tags, recipe_photos, kiln_readings, kiln_firings, kiln_editors, kiln_notes, kiln_photos, fly_kills, dj_sets
- Connection pool: 5 kept open, no cap on extras (`app/database.py`). A request waiting for a connection deadlocks the server, since the wait blocks whatever would return one; a capped pool froze it when the display kiosk's screens refreshed every gallery at once
- Storage:
  - Photos: /mnt/ssd/public-gallery
  - Videos: /mnt/ssd/videos
  - Recipe photos: /mnt/ssd/recipe-photos
  - Kiln photos: /mnt/ssd/kiln-photos
- Dependencies: ffmpeg for video processing

**Beszel Monitoring**
- System health tracking
- Dashboard: http://192.168.1.116:8090 (home LAN)
- Monitoring: CPU, RAM, disk, temperature, Docker containers
- Resource usage: <1% CPU, ~50MB RAM
- Status: Running and operational

**Monitor Agents**
- Every house machine (fart-pi, displaytop, castpi) runs `monitor-agent.service`, which pushes its storage (per disk and partition, including unmounted and unallocated space), memory, cpu and temperature to the backend every 30 s
- The backend keeps the latest report per machine in memory and serves it publicly at `GET /monitor`, for `tyler-schwenk.com/monitor` and the display kiosk's system monitor slot
- Runbook: `pi/docs/services/monitor-agent.md`

**Cloudflare Tunnel**
- Public API access without port forwarding
- Mode: Named tunnel with custom domain
- Domain: api.tyler-schwenk.com
- Tunnel: fart-pi-tunnel
- Target: website-backend-api:8000
- Status: Running and operational

### Phase 2: Media Services (READY TO DEPLOY)

**Immich**
- Photo and video management with mobile backup
- Self-hosted Google Photos alternative
- Features:
  - Automatic mobile backup (iOS/Android apps)
  - Face detection and recognition
  - Object recognition and search
  - Timeline view
  - Albums and sharing
  - Duplicate detection
  - Raw photo and video support
- Components:
  - immich-server (main web interface)
  - immich-microservices (background jobs)
  - immich-machine-learning (AI features)
  - Redis (caching)
  - PostgreSQL (database)
- Storage: /mnt/ssd/photos
- Port: 2283
- Access: http://192.168.1.116:2283 (home LAN)
- Status: Configured, ready to deploy
- Setup: See docs/FORTYLER/immich-setup.md

### Phase 3: File Sharing & Backups (PLANNED)

**Samba**
- Local network file sharing
- SMB/CIFS for Windows/Mac/Linux
- Access Pi files from any local device
- Port: 445
- Local network only

**Backups**
- **Off-site backup** - To parents' house
  - Automated encrypted backups
  - Tool: Probably Restic
  - Target: Another Raspberry Pi
  - Transport between the two houses is undecided (the parents' house is off the home LAN)

## Storage Architecture

### External SSD (`/mnt/ssd/`)
**Purpose**: Store large media files

**Device**: `/dev/sda2` - ext4 partition on a 500GB USB SSD (~268GB usable), mounted by UUID with `nofail`. Mount configuration, safety guards, and recovery steps are in [internal/hardware.md](internal/hardware.md#external-ssd-media-storage).

Directories:
```
/mnt/ssd/
├── db/                 # Website Backend sqlite database (website_backend.db)
├── photos/             # Personal photo library (Immich - future)
├── public-gallery/     # Curated photos for website galleries (Website Backend API)
│   ├── jordan/
│   │   ├── *.jpg       # Original images
│   │   └── thumbnails/ # Auto-generated thumbnails (400x400px)
│   ├── durango/
│   └── ...             # one folder per gallery
├── videos/             # Website videos, named by slug
│   └── thumbnails/     # Video poster frames, named by slug
├── recipe-photos/      # The Kitchen photos
├── kiln-photos/        # Photos Jude adds to kiln firings, a folder per firing
├── dj-sets/            # Recorded DJ sets (mp3), named by start time
├── music/              # Music library: songs/<artist>/, art/, incoming/ (services/music-library.md)
└── dental/             # Tyler's dental records + records.json, 700, synced from the laptop (services/dental-records.md)
```

Containers mount these as `/app/photos`, `/app/videos`, `/app/recipe_photos`, and `/app/kiln_photos`. The database stores the container paths, so moving the host directory doesn't change any rows.

## Website Architecture (tyler-schwenk.github.io)

### Hybrid Frontend + Backend Model

**Frontend:** GitHub Pages (static site)
- Repository: separate from this repo
- Hosting: github.io CDN (fast, global)
- Framework: Next.js with static export

**Backend:** Website Backend API (this repo, on Pi)
- Repository: services/website-backend/
- Hosting: fart-pi (home server)
- Framework: FastAPI + SQLite

### Content Distribution Strategy

**Static Content on GitHub Pages (Fast):**
- Homepage images (hero, backgrounds, icons)
- About page photos
- Navigation assets
- Any images that rarely change
- Location: `/public/images/` in website repo
- **Why**: CDN-backed, globally distributed, sub-100ms load times

**Dynamic Content from Pi API (Slower):**
- Photo galleries (frequent additions/removals)
- Forum posts and comments (Public Square)
- User-uploaded content
- Any content managed via API
- Location: `/mnt/ssd/public-gallery/` on Pi
- **Why**: Easy to update, no Git commits needed, dynamic management

### Gallery Management

All gallery photos and videos are managed via the admin panel at `https://tyler-schwenk.com/admin` (see `website/docs/ADMIN.md`). No SSH or scripts needed for day-to-day updates.

**Admin panel features:**
- Reorder galleries by `display_order` (higher = shown first, auto-increments by 10 on create)
- Edit gallery name, slug, description, public/private toggle
- Delete individual photos or entire galleries
- Upload new photos to existing or new galleries
- Upload videos
- View event RSVPs (grouped by event, with headcount and per-response delete)
- Remote control the display kiosk (displaytop)

### Internal Storage (SD Card)
**Purpose**: System and service configurations

```
/home/tyler/tyler-schwenk.github.io/pi/    # This repo
├── services/                         # Service configs
│   ├── website-backend/             # Deployed
│   ├── beszel/                      # Deployed
│   ├── cloudflared/                 # Deployed
│   └── ...                          # Future services
├── docs/                            # Documentation
└── scripts/                         # Automation scripts
```

Each service directory contains:
- `docker-compose.yml` - Container configuration
- `.env` - Secrets and config (not in Git)
- `data/` - Service databases and caches (if needed)
- `README.md` - Service-specific docs

### Website Backend Request Model

The backend uses the synchronous SQLAlchemy `Session`, so every query blocks the thread it runs on.

- Routes that touch the database are plain `def`. FastAPI runs them in its threadpool, so a slow query doesn't stall other requests.
- A route is `async def` only when it awaits real async I/O: reading an upload, sending mail, calling another service. Its DB work goes in one sync helper called with `await run_in_threadpool(...)`, so a request's session is never used from two threads at once. The helper returns plain data (or a serialized pydantic model), because lazy-loading an ORM relationship on the event loop would block it.
- Never call `db.query`, `db.commit` and friends directly inside an `async def`.

### Database Schema Migrations

`init_db()` creates missing tables with `create_all()`, then runs `run_migrations()` (`app/migrations/`). A migration is a numbered module (`m0004_<name>.py`) with an `upgrade(conn)` function. The runner applies the ones not yet recorded in the `schema_version` table, in order, each in its own transaction with its version row.

To change a column on a table that already exists:

1. Change the model in `app/models/` (one module per feature, all re-exported from `app.models`).
2. Add the next numbered migration that makes the same change on existing databases, using the helpers in `app/migrations/helpers.py` (`add_column_if_missing`, `drop_column_if_present`).
3. Make it check whether the change is already there and do nothing if so. A fresh database gets the new shape from `create_all()` first, so every migration must be a no-op there.

Back up the SQLite file before deploying a migration. `migrate_photos.py` in `scripts/` is a one-time data import through the API, not a schema change, so it isn't a migration.

## Docker Architecture

**How it works:**
- All services run as Docker containers
- Containers are siblings (not nested)
- Each managed by Docker Engine
- Containers access SSD via volume mounts

```
Raspberry Pi OS (Host)
├── Docker Engine
│   ├── website-backend-api (deployed)
│   ├── beszel-hub (deployed)
│   ├── beszel-agent (deployed)
│   ├── cloudflared-tunnel (deployed)
│   └── Future containers (Immich, Samba, etc.)
└── tyler-schwenk.github.io/pi/ (This repo - config files)
```

**Volume mounting example:**
```yaml
services:
  website-backend:
    volumes:
      - /mnt/ssd/public-gallery:/app/photos:ro
      - ./data:/app/data
```

## Network Architecture

### Local Network Access
```
Your Browser → 192.168.1.116:8000 → Website Backend API
```
- Direct access when on home network
- Fast (local speeds)
- SSH and every private service port (8000, 8090, 2283) work this way
- Away from home, SSH over Tailscale (`ssh tyler@fart-pi.taila4ff35.ts.net`) from any device on our tailnet

### Friends Access (via Tailscale)
```
Friend's machine → tailnet → Pi (tailscale0) → service
```
- fart-pi is on our own tailnet; friends get in when we share fart-pi with them, and they share their machines back
- What shared-in friends can reach is set by our tailnet ACLs (`autogroup:shared`)
- Runbook: `pi/docs/services/tailscale.md`

### Public Access (via Cloudflare Tunnel)
```
Visitor's Browser → Cloudflare Edge → Tunnel → Pi → Website Backend API
```
- For public website visitors (tyler-schwenk.com integration)
- No VPN required
- Domain: https://api.tyler-schwenk.com

**Cloudflare Tunnel Benefits:**
- Public access, no router configuration
- Free SSL/TLS certificates
- DDoS protection

**Cloudflare Tunnel Limits:**
- Request bodies are capped at 100 MB on the free plan, so large uploads (videos over 100 MB) can't go through `api.tyler-schwenk.com`. Upload those directly to the Pi over the LAN (`http://192.168.1.116:8000/videos`)

### Service Port Plan

| Service | Port | Home LAN | Public Remote | Tailnet |
|---------|------|----------|---------------|---------|
| Website Backend | 8000 | Yes | Via Tunnel | Per ACLs |
| Beszel | 8090 | Yes | No | Per ACLs |
| DJ Stream (icecast) | 8010 | Yes | No (relayed by the backend at `/dj/live`) | Per ACLs |
| Immich | 2283 | Planned | No | Per ACLs |
| Samba | 445 | Planned | No | Per ACLs |

## Security Approach

**Remote Access:**
- Private access (SSH, Beszel, direct API) is home LAN, plus our tailnet and friends we've shared fart-pi with, as allowed by our tailnet ACLs
- Public access via Cloudflare Tunnel — gallery/video reads are public; Public Square reads AND writes (post/comment/vote) are public and rate-limited per IP; admin-only writes (gallery/video management, Public Square moderation) require a JWT
- The visitor IP for rate limits comes from `CF-Connecting-IP` only on requests from the cloudflared container, so LAN and tailnet clients can't fake it (see "Client IP" in `pi/docs/api.md`)
- No ports exposed directly to internet
- No router port forwarding

**Container Isolation:**
- Each service in own container
- Dedicated Docker networks where needed
- Read-only mounts for shared storage

**Secrets Management:**
- Passwords in `.env` files
- `.env` files not committed to Git
- JWT auth for API write operations

**Regular Updates:**
- Docker images kept updated
- Pi OS security updates
- Monitor security advisories

## Backup Strategy (Planned)

### What to Backup
**Critical (daily):**
- Photo library (public-gallery)
- Service databases (website_backend.db)
- User data

**Important (weekly):**
- Service configurations

**Low priority:**
- Cached data
- Thumbnails (can be regenerated)

### Backup Target
- Another Raspberry Pi at parents' house
- Transport undecided (off the home LAN)
- Automated via cron

### Backup Tool
Probably Restic:
- Encrypted backups
- Incremental (deduplication)
- Reliable restore
- Low overhead

## Implementation Status

### Phase 1: Core Infrastructure (COMPLETED)

**Deployed:**
- Website Backend API (FastAPI + SQLite)
  - Photo galleries: 16 albums, 255 photos migrated
  - Public Square routers: Implemented — anonymous posts/comments/votes, admin moderation (see `pi/docs/api.md`)
- Beszel monitoring
- Cloudflare Tunnel (quick tunnel mode)

**Verified:**
- Gallery API endpoints functional
- Public access via Cloudflare tunnel working
- Automatic thumbnail generation
- SSH and direct service access over the home LAN
- Beszel monitoring active

### Phase 2: Expand Services (PLANNED)

**Next:**
- Immich photo management
- Samba file sharing
- Off-site backup system
- Consider permanent domain for tunnel

## Open Questions

### Website Backend
- [x] Public Square is anonymous by design — no auth routers, see `pi/docs/api.md`
- [x] Rate limiting on Public Square post/comment/vote creation, per IP
- [x] Moderation: admin-only hard delete for posts/comments (via the `/admin` panel)
- [ ] Custom domain for permanent tunnel URL
- [ ] Deploy note: `Post`/`Comment` models existed in code (unused) before Public Square shipped. There's no Alembic — `init_db()` only creates missing tables, it won't alter existing ones. Before first deploying the new schema, drop the old (empty) tables on the Pi so they get recreated correctly: `sqlite3 website_backend.db "DROP TABLE IF EXISTS posts; DROP TABLE IF EXISTS comments;"`. Also set `IP_HASH_SALT` in the Pi's `.env` (e.g. `openssl rand -hex 32`) before starting the service.
- [ ] Deploy note: The Kitchen (recipes) adds new tables only (`recipes`, `tags`, `recipe_tags`, `recipe_photos`, including the `recipes.link` column) so `init_db()` creates them automatically on first startup after deploy -- no manual SQL needed **as long as this is the first deploy of the feature**. If `recipes` was already created on the Pi from an earlier deploy (before `link` was added), `init_db()` won't retroactively add the column -- add it manually first: `sqlite3 website_backend.db "ALTER TABLE recipes ADD COLUMN link VARCHAR(500)"`. It does need a new bind mount, `/mnt/ssd/recipe-photos:/app/recipe_photos` (see `docker-compose.yml`); Docker creates that host directory automatically if it doesn't exist yet, but confirm the external SSD is mounted first.

### Future Services
- [ ] Immich: Disable ML on Pi 5 for performance?
- [ ] Storage sizing for Immich
- [ ] Samba security configuration
- [ ] Off-site backup frequency and retention

### Phase 2+: Backups
- [ ] Backup frequency?
- [ ] Retention periods?
- [ ] Test restore how often?

## Key Learning Points

### From Docker Discussion
- **Containers are siblings**: Not nested, all at same level
- **This repo is config**: Not a running container itself
- **Volume mounts**: How containers access host filesystem
- **Port mapping**: How host ports reach containers

### From Architecture Discussion
- **Orchestration**: Docker Compose reads configs and manages containers

## Design Principles

1. **Deploy gradually**: One service at a time, test thoroughly
2. **Document reality**: Update docs after implementation, not speculation
3. **Keep it simple**: Avoid premature complexity
4. **Test backups**: Verify restores actually work
5. **Security first**: Default to secure, relax if needed
6. **Monitor everything**: Know when things break

## Resources

- [Docker Compose Docs](https://docs.docker.com/compose/)
- [Raspberry Pi Docs](https://www.raspberrypi.com/documentation/)

---

**Note**: This document will evolve. Current state reflects planning and understanding, not implemented reality. Update after each deployment and based on real-world experience.

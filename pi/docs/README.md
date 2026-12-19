# Documentation Index

Documentation for fart-pi Raspberry Pi 5 home server.

## Current Documentation

### Planning & Architecture
- [**Architecture Plan**](architecture.md) - System design, planned services, and deployment status
- [**Website Integration**](website-integration.md) - How to integrate GitHub Pages frontend with Pi backend

### External Documentation
- [**Website Backend API**](api.md) - Auth model, rate limits, uploads, errors and per-router behavior. Endpoint shapes are at https://api.tyler-schwenk.com/docs
- [**Website Integration**](website-integration.md) - How to integrate GitHub Pages frontend with Pi backend

### Services
- [**Website Backend**](api.md) - Public Square (forum), galleries, videos, recipes, kiln, DJ stream and the rest of the API
- [**Beszel**](services/beszel.md) - System monitoring and health tracking
- [**Cloudflare Tunnel**](services/cloudflare-tunnel.md) - Public API access
- [**Tailscale**](services/tailscale.md) - Our tailnet, and sharing machines with friends' tailnets
- [**Display Kiosk**](services/display-kiosk.md) - Always-on monitor (displaytop) showing the `/display` rotation
- [**House Ghost**](services/house-ghost.md) - Scary voice greets roommates through the speakers when their phone joins the Wi-Fi
- [**Speaker Agent**](services/speaker-agent.md) - Plays all the house's audio on the big speakers plugged into displaytop
- [**Bluetooth Speaker**](services/bt-speaker.md) - Phones pair with displaytop to play music on the big speakers, started from the admin page
- [**Entrance Song**](services/entrance-song.md) - Admin page button that plays an intro song through the speakers, with a countdown to the drop
- [**Mallard Quacks**](services/mallard-quacks.md) - Every new mallard counted quacks on the big speakers and takes over the display
- [**Presence Agent**](services/presence-agent.md) - Who's home, from whose phone is on the Wi-Fi, for the admin page
- [**Monitor Agent**](services/monitor-agent.md) - Each house machine reports its storage, memory and temperature for the `/monitor` page
- [**Kiln Logger**](services/kiln-logger.md) - Kiln temperature logging from castpi (Pi 3B+) to fart-pi, and how that Pi is set up
- [**DJ Stream**](services/dj-stream.md) - Live stream from rekordbox on the DJ laptop to the Opium Den's live section, with every session recorded
- [**Music Library**](services/music-library.md) - Our own music on the SSD: logins, getting songs in, pulling the dj ones for rekordbox
- [**Analytics**](services/analytics.md) - The website's own page view counts, with known people (logins, den chat names) split out
- [**Peer Watch**](services/peer-watch.md) - fart-pi and displaytop watch and fix each other, and displaytop backs up fart-pi nightly
- [**Offsite Backup**](services/offsite-backup.md) - Nightly encrypted restic backup of fart-pi to Kyle's mattbot
- [**Trash Reminder**](services/trash-reminder.md) - Thursday trash reminders in Matt's voice, and the display kiosk takeover

### For Tyler
- [**Tyler's Quick Reference**](FORTYLER/README.md) - Practical guides and workflows

## System Overview

**What's deployed:**
- Raspberry Pi 5 running Pi OS (hostname: fart-pi)
- Website Backend API (forum + photo galleries)
- Beszel system monitoring
- Cloudflare Tunnel (public API access)
- External SSD for media storage
- Display Kiosk (hostname: displaytop) - separate Surface Laptop 3 driving an always-on pair of screens
- Kiln Logger (hostname: castpi) - separate Pi 3B+ that reads the kiln's thermocouple and sends readings to the website backend

**What's planned:**
- Immich photo management
- Samba file sharing
- Off-site backups

See [Architecture Plan](architecture.md) for full details.

## Quick Reference

### Access

**SSH (home LAN only, 192.168.1.0/24)**:
```bash
ssh tyler@192.168.1.116      # Via Ethernet (primary)
```

Off the home network, use Tailscale: `ssh tyler@fart-pi.taila4ff35.ts.net` (see [services/tailscale.md](services/tailscale.md)).

**Web Services**:
- Website Backend API: http://192.168.1.116:8000 (home LAN) or http://localhost:8000 (on Pi)
- Public API: https://api.tyler-schwenk.com
- Beszel: http://192.168.1.116:8090 (home LAN)

### Common Commands

**Check running services**:
```bash
docker ps
```

**Manage a service**:
```bash
cd ~/tyler-schwenk.github.io/pi/services/<service-name>
docker compose logs       # View logs
docker compose restart    # Restart
docker compose down       # Stop
docker compose up -d      # Start
```

**Update repository**:
```bash
cd ~/tyler-schwenk.github.io/pi
git pull
```

## Documentation Principles

All documentation follows these rules:

1. **Current state only** - No historical changes
2. **No emojis** - Clean, professional docs
3. **Focus on behavior** - Data formats, APIs, how things work
4. **Keep updated** - Docs reflect reality, not speculation

## Structure

```
docs/
├── README.md                      # This file
├── architecture.md                # System design and deployment status
├── website-integration.md         # Frontend integration guide
├── api.md                         # API auth, limits, uploads, behavior
├── services/
│   ├── beszel.md                  # Monitoring setup
│   ├── cloudflare-tunnel.md       # Public access setup
│   ├── tailscale.md               # Tailnet + machine sharing with friends
│   └── display-kiosk.md           # displaytop: always-on display kiosk setup
├── FORTYLER/
│   ├── README.md                  # Quick reference index
│   ├── photo-upload-workflow.md   # Adding new photos
│   └── public-api-setup.md        # Tunnel setup guide
└── internal/
    ├── README.md                  # Internal reference
    ├── hardware.md                # Hardware specs
    └── deployment.md              # Deployment procedures
```

## Resources

- [Docker Compose Docs](https://docs.docker.com/compose/)
- [Raspberry Pi Documentation](https://www.raspberrypi.com/documentation/)

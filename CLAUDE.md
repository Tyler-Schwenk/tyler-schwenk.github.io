# tyler-schwenk.com monorepo

- `website/`: Next.js static site. A push to main deploys it to GitHub Pages (`.github/workflows/deploy.yml`, builds from `website/`).
- `website/den/`: a second Next.js app, opiumden.live (the opium den's live section), sharing `website/`'s components. The same push deploys it: `website/docs/DEN_SITE.md`.
- `mobile/`: the opium den's iPhone and Android app (Expo), on the same backend and importing `website/`'s React-free den files. Nothing deploys it: `mobile/docs/APP.md`, `mobile/docs/RELEASE.md`.
- `pi/`: FastAPI backend and Docker Compose services for the fart-pi home server. The Pi pulls this repo and runs them.
- `input/`: gitignored source media, one folder per feature (`input/disco/`, `input/opium-den/`...): full-size art, raw video, copyrighted songs. New source files go here, not the repo root. Each feature's docs say what was cut from them.

Rules for one side load when you touch it: `.claude/rules/website.md`, `.claude/rules/mobile.md`, `.claude/rules/pi.md`.

## Privacy

The repo is public. `input/dental/` holds Tyler's dental records and their `records.json`, synced to the Pi for `/dental`. Nothing from them goes in git, docs, code or commit messages, and never write out an SSN. Runbook: `pi/docs/services/dental-records.md`.

## Docs

`website/docs/`, `mobile/docs/` and `pi/docs/` describe how each feature works. Read the relevant doc before changing a feature, and update it in the same change. If a doc disagrees with the code, the code is right: fix the doc and say so. Docs describe current behavior (data formats, APIs, how things fit together), never change history.

## Code

- Constants get names; ones with units get a unit suffix (`_ms`, `_s`, `_px`, `_m`).
- No emojis anywhere.
- Max 3 levels of nesting; use early returns and helpers.
- Error messages say what failed, why, and what to do next.
- Comments and docstrings are casual, lowercase, brief, like a note to a teammate. Docstrings only where the name and types don't already say it.
- If something you added doesn't work, remove it before trying something else.

## Checks

A hook lints each edited file (eslint for `website/` TS, ruff for `pi/` Python), and a Stop hook runs `tsc --noEmit` and ruff on changed code before you finish. Tests aren't hooked: run them for what you changed (commands in the rules files).

## Shipping

When a change is finished and its checks pass, commit it, push to main and deploy it without asking. A push to main deploys the website. Pi changes also need `/deploy-pi` after the push. Commit messages are short and lowercase, with an optional area prefix: `dental: by-tooth view`.

## Machines

| Host | Role | SSH | Runbook |
|---|---|---|---|
| fart-pi | Pi 5, the backend. `api.tyler-schwenk.com` is a Cloudflare Tunnel to its port 8000 | `tyler@192.168.1.116` (LAN), `tyler@fart-pi.taila4ff35.ts.net` (Tailscale) | `pi/docs/internal/deployment.md` |
| displaytop | Surface Laptop 3 kiosk showing `/display`; the big speakers on its headphone jack play all the house audio | `tyler@192.168.1.192` (LAN), `tyler@displaytop.taila4ff35.ts.net` (Tailscale) | `pi/docs/services/display-kiosk.md`, `speaker-agent.md` |
| castpi | Pi 3B+ kiln logger, usually only on during a firing. Read-only SD (RAM overlay): turn the overlay off before changing anything | `tyler@192.168.1.114` | `pi/docs/services/kiln-logger.md` |

- Private ports (8000 API, 8090 Beszel, 2283 Immich, 8010 icecast) are LAN or tailnet only.
- Tailscale: our own tailnet, machines shared both ways with friends, ACLs decide what they reach: `pi/docs/services/tailscale.md`.
- fart-pi and displaytop watch and fix each other, and displaytop backs fart-pi up nightly: `pi/docs/services/peer-watch.md`. fart-pi also sends an encrypted nightly backup to Kyle's mattbot: `pi/docs/services/offsite-backup.md`.
- Each host runs `monitor-agent.service`, reporting to `/monitor` every 30 s: `pi/docs/services/monitor-agent.md`.
- DJ stream: butt on Tyler's laptop to icecast on fart-pi, relayed at `/dj/live`: `pi/docs/services/dj-stream.md`.

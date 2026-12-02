# Claude Code Instructions

## Project Overview

Personal website and home server monorepo for tyler-schwenk.com.

### Repository Structure

```
tyler-schwenk.github.io/      (monorepo root)
├── website/                   Next.js frontend, deployed to GitHub Pages
├── pi/                        Raspberry Pi 5 backend (Docker services + FastAPI)
└── input/                     Source media, gitignored (see below)
```

- **website/** — Next.js static site (`output: 'export'`). Deployed automatically to tyler-schwenk.com via GitHub Actions on push to main.
- **pi/** — FastAPI backend + Docker Compose configs for fart-pi home server. Pulled and run on the Pi separately.
- **input/** — Gitignored masters the site's media is cut from, one folder per feature (`input/disco/`, `input/opium-den/`, `input/entrance/`): full-size art, raw video edits, copyrighted songs. Put new source files here, not in the repo root. The docs for each feature say what was made from them. `input/dental/` is Tyler's private dental records and their `records.json` manifest, synced to the Pi for `/dental`. Nothing from it ever goes in the repo, docs included (`pi/docs/services/dental-records.md`).

### Documentation

Each subproject has its own `docs/` folder co-located with its code:

- `website/docs/` — Frontend documentation (gallery, SEO, routing, etc.)
- `pi/docs/` — Backend documentation (API reference, architecture, deployment, services)

These docs are authoritative and must be referenced before making changes. Keep them up to date as changes are made — add new docs as needed, remove docs that are no longer accurate or redundant.

In-code docstrings must always be accurate and up to date.

---

## Global Coding Rules

1. Use clear, well-structured code that prioritizes readability, reuse, and correctness.
2. Avoid deep nesting — max 3 indentation levels. Prefer early returns and helper functions over nesting.
3. No magic numbers — all constants must be named and centralized.
4. No emojis anywhere in code, logs, comments, or documentation.
5. Reuse existing code whenever possible. Reduce duplication.
6. Optimize for long-term maintainability and readability.
7. Do not document change history or current changes. Only document how the system works today — focus on data formats, schemas, APIs, and behavior.
8. When modifying a file, read the entire file first and ensure no compile, runtime, or logical errors are introduced.
9. All functions and classes must have docstrings (Python: PEP 257, Google or NumPy style; JS/TS: JSDoc). Docstrings must describe purpose, inputs, outputs, and side effects if any.
10. Comments explain WHY, not WHAT. Only comment when it adds real value.
11. Comments and docstrings use casual, conversational style — lowercase preferred except for proper nouns and acronyms. Brief and direct, no fluff. Use contractions. Talk like explaining to a teammate.
12. Constants with units get unit suffixes: `_s`, `_ms`, `_m`, `_px`, etc.
13. All imports at the top of the file unless there is a very specific reason otherwise.
14. Error messages must explain what failed, why, and what to do next. Vague errors are useless.
15. Code must be deterministic and reproducible — no implicit global state, user shell config, or interactive input unless explicitly stated.
16. Code must be idempotent when applicable (scripts, provisioning, migrations).
17. If added code doesn't work, remove it before trying other solutions. No dead code.
18. Avoid clever or non-obvious constructs when a simpler explicit solution exists.
19. Simple when possible, but no simpler. Function if a function works, class only if needed.
20. When creating a reusable function, consider a shared utility instead of duplicating logic.
21. Code changes should be small and logically complete.

## JSDoc Standards (website/)

**Required for:**
- Service functions and utility exports
- Custom hooks
- Component exports (especially reusable ones)

**Format:**
```javascript
/**
 * Brief description of what the function does.
 * @param {Type} paramName - Parameter description.
 * @returns {Promise<Type>} Description of return value.
 */
export const functionName = async (paramName) => {
```

**Update JSDoc when:**
- Adding new parameters to existing functions
- Changing return types
- Adding new exported functions
- Modifying function behavior significantly

## After Making Code Changes — Mandatory Verification

After any file modifications:

A `PostToolUse` hook (`.claude/hooks/lint-edited-file.mjs`) runs eslint on edited `website/` TS files and ruff on edited `pi/` Python files automatically. It does not replace `tsc --noEmit`, which still needs to run by hand before a task is finished.

1. Run type checks / linters on changed files (`tsc --noEmit` for TypeScript, `ruff` or `mypy` for Python).
2. Re-read the modified file to verify:
   - No bracket/brace mismatches
   - No orphaned code fragments from incomplete edits
   - No syntax errors
   - All try blocks have catch/finally
   - All loops properly closed
   - No duplicate function definitions or code blocks
3. Never mark a task complete until verification passes.

## Coding Standards

### Website (Next.js / TypeScript)

- Static export target — no server-side features (`output: 'export'` in next.config.ts)
- All pages in `website/app/` using App Router conventions
- Client components must be explicitly marked with `'use client'`
- Images in `website/public/images/`, fetched at runtime from `https://api.tyler-schwenk.com` for galleries
- Where files go (`lib/` is generic only; a feature's calls, components and hooks live together) and how to talk to the backend: `website/docs/CONVENTIONS.md`

### Pi Backend (FastAPI / Python)

- Docker Compose services in `pi/services/`
- FastAPI app in `pi/services/website-backend/app/`
- SQLite database — do not switch to another DB without updating `pi/docs/architecture.md`
- Modular architecture — separate routers, services, and models
- Always catch and log errors with context
- Routes that use the sync SQLAlchemy session are plain `def` (FastAPI runs them in its threadpool). Use `async def` only when the route awaits real async I/O (reading an upload, sending mail, calling another service), and there push all of the request's DB work into one sync helper called with `await run_in_threadpool(...)`. A DB call directly inside an `async def` blocks every other request.

## Infrastructure

- **GitHub Actions**: Build runs from `website/` subdirectory (see `.github/workflows/deploy.yml`)
- **Pi deployment**: SSH to fart-pi, pull from this repo, run services from `pi/services/`
- **Public API**: `https://api.tyler-schwenk.com` via Cloudflare Tunnel pointing to Pi port 8000
- **Pi access over LAN**: `ssh tyler@192.168.1.116` (Ethernet, primary). Must be on the home network (192.168.1.0/24). Private service ports (8000 API, 8090 Beszel, 2283 Immich) are LAN-only too, except for tailnet access below. Away from home: `ssh tyler@fart-pi.taila4ff35.ts.net` over Tailscale
- **Tailscale**: fart-pi (`100.91.171.58`) is on our own tailnet; we swap access with friends by sharing individual machines both ways. Our ACLs decide what shared-in friends can reach. Runbook: `pi/docs/services/tailscale.md`
- **Display kiosk**: `displaytop` (Surface Laptop 3, Ubuntu Server) drives the always-on screens showing `tyler-schwenk.com/display`. SSH over Wi-Fi: `ssh tyler@192.168.1.192` (DHCP reservation in the router). Full setup/rebuild runbook: `pi/docs/services/display-kiosk.md`; surf cam agent: `pi/services/surfcam-agent/README.md`. It also has the big speakers on its headphone jack, and plays all the house's audio: `pi/docs/services/speaker-agent.md`
- **Cast receiver**: `castpi` (Pi 3B+, Raspberry Pi OS Lite) behind the opium den TV, an AirPlay mirroring receiver ("Opium Den TV") via UxPlay. SSH over Wi-Fi: `ssh tyler@192.168.1.114`. The SD card is read-only (RAM overlay) so it survives power pulls; changes need the overlay turned off first. Runbook: `pi/docs/services/cast-receiver.md`
- **Kiln logger**: castpi also reads the kiln's thermocouple (MAX31856 over SPI) and sends readings to the backend on fart-pi. Runbook: `pi/docs/services/kiln-logger.md`
- **Monitor agents**: fart-pi, displaytop and castpi each run `monitor-agent.service`, reporting storage (per partition, including unmounted/unallocated space), memory, cpu and temperature to the backend every 30 s for `tyler-schwenk.com/monitor` and the display's monitor slot. Runbook: `pi/docs/services/monitor-agent.md`
- **DJ stream**: butt on Tyler's laptop streams rekordbox's master to icecast on fart-pi (port 8010, LAN/tailnet only); the backend records each session and relays it at `/dj/live` for the Opium Den page. Runbook: `pi/docs/services/dj-stream.md`
- **PowerShell**: Quote comma-separated lists when needed

## When Making Changes

1. **Read docs first**: Check `website/docs/` or `pi/docs/` for relevant documentation before making changes.
2. **Update docs**: Keep docs in sync with code changes.
3. **For Pi changes**: Test locally with Docker before deploying to fart-pi.

## Code Review Checklist

- [ ] Follows modular architecture
- [ ] Handles errors gracefully with context
- [ ] JSDoc/docstrings on all exported functions and classes
- [ ] Documentation updated if API or schema changed
- [ ] No hardcoded secrets or credentials

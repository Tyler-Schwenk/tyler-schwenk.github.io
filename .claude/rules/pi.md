---
paths:
  - "pi/**"
---

# Pi backend (FastAPI)

- The app is in `pi/services/website-backend/app/`: routers, services and models stay separate.
- SQLite only. Switching databases means updating `pi/docs/architecture.md` first.
- Routes that use the sync SQLAlchemy session are plain `def`. Use `async def` only when the route awaits real async I/O (reading an upload, sending mail, calling another service), and then do all of its DB work in one sync helper called with `await run_in_threadpool(...)`. A DB call directly inside `async def` blocks every other request.
- Catch and log errors with enough context to debug from the Pi's logs alone.
- Docker Compose services live in `pi/services/<name>/`. Try compose changes locally before deploying. Deploying is `/deploy-pi`.
- Checks, from the repo root with `.venv` active: `ruff check pi/`, and `python -m pytest` from `pi/services/website-backend/` (`tests/conftest.py` sets the env vars).

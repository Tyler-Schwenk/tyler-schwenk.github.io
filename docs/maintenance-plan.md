# Maintenance Plan

Working document from a repo-wide audit. Each task is meant to be handed to
one agent session on its own. Delete this file once every task is checked
off: per the repo docs policy, docs describe how the system works today, not
planned work.

## Status

Check a task off here when its "Done when" is met and verified.

Phase 1: Guardrails
- [x] T1. Ruff config and safe autofix
- [x] T2. CI checks for `pi/`
- [x] T3. CI runtime bump, Dependabot, version alignment
- [x] T4. Claude Code verification hooks
- [x] T5. Repo hygiene and duplicated docs
- [ ] T6. Consolidate the backend API docs

Phase 2: Backend
- [x] T7. Backend smoke test suite
- [ ] T8. Stop blocking the event loop with sync DB calls
- [x] T9. Versioned schema migrations
- [x] T10. Split `models.py` and `schemas.py` by feature

Phase 3: Frontend
- [ ] T11. Shared fetch helper
- [ ] T12. Move inline fetches into feature API modules
- [ ] T13. Consolidate polling
- [ ] T14. Feature code co-location
- [ ] T15. Split `PacTylerMapClient.tsx`
- [ ] T16. Unit tests for pure frontend logic

Phase 4: Needs Tyler
- [ ] T17. Get unused large media out of the repo

---

## Rules for the agent doing a task

1. **Do exactly one task.** Do only the task you were given. Don't fix other
   things you notice; list them in your report instead.
2. **Read CLAUDE.md first.** All of its rules apply: no emojis, no magic
   numbers, casual lowercase docstrings and comments, and read the whole file
   before editing it.
3. **Read the relevant docs** (`website/docs/`, `pi/docs/`) before you change
   code, and update them after if the behavior or structure changed.
4. **No git commands.** No commit, push, branch, stash, `git rm` or
   `git mv`. Make plain file changes and stop. Tyler handles git.
5. **Find code by searching, never by line number.** Line numbers drift. If
   the code doesn't match what a task describes, stop and report. Don't
   improvise.
6. **Behavior stays the same** unless the task says otherwise. These are
   cleanups, not features.
7. **Verify before reporting.** Run every command in the task's "Verify"
   section. If something can't be run here (for example, it needs the Pi),
   say so explicitly. Don't skip it silently.
8. **Check off the task** in the Status list above when it's done. End with
   a short report: what changed, the verify output, and anything Tyler needs
   to do (deploy, test in a browser, decide something).

Baseline at plan time, from `website/`: `npx tsc --noEmit` passes, and
`npx eslint` reports 0 errors and 4 warnings. From the repo root:
`ruff check pi/` reports 503 findings.

---

## Phase 1: Guardrails

Do these first. They're cheap, and they catch the mistakes the later tasks
could otherwise introduce.

### T1. Ruff config and safe autofix

**Why:** `pi/pyproject.toml` configures ruff, but the 503 findings get
ignored because they're mostly noise. 128 of them are `B008` false
positives: FastAPI's `Depends()` / `Query()` / `File()` in default
arguments is the intended pattern.

**Do:**
- In `pi/pyproject.toml`, keep `B008` enabled but tell it about FastAPI's
  callables via
  `[tool.ruff.lint.flake8-bugbear] extend-immutable-calls = [...]`
  (`fastapi.Depends`, `fastapi.Query`, `fastapi.File`, `fastapi.Form`,
  `fastapi.Header`, `fastapi.Path`, `fastapi.Body`, `fastapi.Cookie`).
- Run `ruff check pi/ --fix` (safe fixes only, never `--unsafe-fixes`).
  This handles the import sorting and the `Optional[X]` -> `X | None` /
  `List` -> `list` rewrites.
- Fix the remaining handful by hand (`B904`, `E712`, `B905`, and any `B008`
  that's genuinely a bug). For `E712` in SQLAlchemy filters
  (`Model.col == True`), use `Model.col.is_(True)`. Don't drop the
  comparison, because SQLAlchemy needs it.
- Some services run on Python older than 3.11 (castpi's Pi OS, displaytop's
  Ubuntu). Before relying on newer syntax there, check each service's README
  or docs for its Python version. `X | None` needs 3.10+. If a service runs
  older than that, add a per-directory `target-version` override instead.

**Verify:** `ruff check pi/` reports 0 findings. Run
`python -c "from app.main import app"` from
`pi/services/website-backend` if its deps are installed. Run
`python -m py_compile` on every changed file.

**Done when:** `ruff check pi/` is clean and nothing behaves differently.

### T2. CI checks for `pi/`

**Why:** CI only checks `website/`. Python changes deploy to the Pi with no
check at all.

**Depends on:** T1.

**Do:**
- Add `.github/workflows/pi-checks.yml`. Run it on push and pull_request
  when `pi/**` changes, and keep it separate from `deploy.yml` so a Python
  failure never blocks a website deploy.
- Steps: set up Python 3.11 (it matches the backend Dockerfile), install
  ruff, run `ruff check pi/`, then install
  `pi/services/website-backend/requirements.txt` and run
  `python -c "from app.main import app"` from that directory.
- Watch out: the root `.gitignore` has a bare `deploy.yml` line.
  `.github/workflows/deploy.yml` is still tracked because it was added
  before that line. Don't name the new file `deploy.yml`. Note the line in
  your report; don't remove it, since it may be guarding something else.

**Verify:** the YAML parses
(`python -c "import yaml; yaml.safe_load(open('.github/workflows/pi-checks.yml'))"`).
Run the workflow's commands locally and confirm they pass.

**Done when:** the workflow exists, and its commands pass locally.

### T3. CI runtime bump, Dependabot, version alignment

**Why:** `deploy.yml` uses Node 20, which went end-of-life in April 2026.
Nothing flags outdated dependencies. `eslint-config-next` is pinned to
16.0.10 while `next` is `^16.1.6`.

**Do:**
- In `.github/workflows/deploy.yml`, change `node-version` to `'22'`.
- Add `.github/dependabot.yml` with a monthly schedule for: `npm` in
  `/website`, `pip` in `/pi/services/website-backend`, and
  `github-actions` in `/`. Group the npm minor and patch updates into one
  PR so it isn't noisy.
- In `website/`, align `eslint-config-next` with the installed `next`
  version (check `npm ls next`).

**Verify:** from `website/`, run `npm install`, `npx tsc --noEmit`,
`npx eslint` (still 0 errors) and `npm run build`. Both YAML files parse.

**Done when:** the build passes on the new versions and Dependabot is
configured.

### T4. Claude Code verification hooks

**Why:** CLAUDE.md requires type checking and linting after every edit, but
that relies on the agent remembering. A hook makes it automatic. All work on
this repo happens through Claude Code.

**Do:**
- Load the `update-config` skill first. It has the hook format.
- Add a committed `.claude/settings.json` (`settings.local.json` is
  gitignored and stays personal) with a `PostToolUse` hook on `Edit|Write`
  that:
  - for `website/**/*.ts(x)`: runs `npx eslint <file>` from `website/`
  - for `pi/**/*.py`: runs `ruff check <file>`
  - surfaces failures back to the agent and ignores every other file type.
- Put the hook's logic in a small script under `.claude/hooks/` instead of
  inlining shell in the JSON. Keep it fast: per file only, no full `tsc`.
- Add one line to CLAUDE.md's "Mandatory Verification" section saying the
  hook exists, and that `tsc --noEmit` still needs to run by hand before a
  task is finished.

**Verify:** edit a `.tsx` file and a `.py` file with a deliberate lint
error, and confirm the hook reports each one. Revert the deliberate errors.

**Done when:** the hooks fire, catch real errors, and stay quiet on clean
files.

### T5. Repo hygiene and duplicated docs

**Why:** Stale and duplicated information sends future agents in the wrong
direction.

**Do each, independently:**
- `README.md`: remove the throwaway lines between the first paragraph and
  `## Structure` (the "redeploy" and "6 7" lines). It's a public repo.
- `website/package.json`: update `description` to describe the site as it
  is now (a personal site plus home-server dashboards), not a "professional
  portfolio".
- `website/bikeinfo.csv`: nothing references it. Confirm with a grep, then
  move it to `input/biking/` (gitignored) instead of deleting it.
- `.github/copilot-instructions.md` is an outdated copy of CLAUDE.md, and
  Copilot isn't used. Delete it, and delete
  `"github.copilot.chat.codeGeneration.useInstructionFiles"` from
  `.vscode/settings.json` (delete the file if that leaves it empty).
- SSH and deploy info lives in three places that disagree (CLAUDE.md
  Infrastructure, `docs/development.md`, `pi/docs/FORTYLER/README.md`). The
  Wi-Fi IP in the last two is a stale DHCP address. Keep the canonical
  copies in CLAUDE.md (addresses) and `pi/docs/internal/deployment.md`
  (procedure). In `docs/development.md`, replace the manual
  pull-and-compose steps with `pi/scripts/deploy.sh` (read that script
  first). In the other two places, replace the duplicated blocks with links.
- `pi/docs/FORTYLER/admin-upload-page.html`: check whether it's a
  leftover from before the Next.js `/admin` page. If nothing current links
  to it and `website/app/admin` replaces it, list it in your report as a
  deletion candidate. Don't delete it.

**Verify:** grep for each removed or moved file name to confirm no broken
references remain.

**Done when:** every item is done or explicitly reported.

### T6. Consolidate the backend API docs

**Why:** About 3,400 lines of hand-written API reference overlap each
other: `pi/docs/api/website-backend-api.md` (about 2,000 lines),
`pi/docs/api/video-api-reference.md`,
`pi/docs/external/gallery-api-reference.md` and
`pi/docs/external/frontend-integration.md`. FastAPI already serves an
always-accurate schema at `https://api.tyler-schwenk.com/docs`.
Hand-maintained request and response shapes go stale.

**Do:**
- Read all four files and `pi/docs/README.md`.
- Produce one `pi/docs/api.md` that covers what OpenAPI can't: the auth
  model (admin JWT, the per-device tokens like `KIOSK_TOKEN` and
  `KILN_TOKEN`, guest DJ logins), rate limits, upload conventions (chunked
  video, HEIC), CORS, error format, and a one-line-per-router table of what
  each router is for and who calls it. Link to `/docs` for the endpoint
  shapes.
- Delete the four old files and the now-empty folders. Update every link
  to them: grep `website/docs`, `pi/docs`, CLAUDE.md and the READMEs.

**Verify:** spot-check 3 behaviors described in the new doc against the
router code. Grep for the old file names and confirm none remain.

**Done when:** there's one API doc, no stale links, and nothing important
was dropped. List anything you weren't sure about in the report.

---

## Phase 2: Backend

Everything here is under `pi/services/website-backend/`. Do T7 first: it's
the safety net for T8 to T10.

### T7. Backend smoke test suite

**Why:** There are zero tests. Without them, no refactor below can be
checked beyond "it imports".

**Do:**
- Add `requirements-dev.txt` (pin `pytest` and `httpx`) and a `tests/`
  directory.
- `tests/conftest.py`: read `app/config.py` and `app/database.py` first.
  Point `DATABASE_URL` at a temp SQLite file and every media directory at
  `tmp_path`, set the secrets to test values, all **before** importing
  `app`. Give each test a fresh DB.
- The app lifespan starts `dj_stream.watcher`. Make sure tests don't start
  it, or that it stops cleanly. Read `app/dj_stream.py` and pick the least
  invasive way. If that needs a small code change, keep it minimal and
  explain it.
- Write at least one test per router that hits a main read endpoint, plus:
  admin-only endpoints return 401 without a token, login fails with bad
  credentials, a public square post can be created and then listed, and
  `/health` responds.
- Add `pytest` to the T2 workflow if T2 is done.
- Document how to run the tests in `pi/services/website-backend/README.md`.

**Verify:** `python -m pytest` passes from `pi/services/website-backend/`.

**Done when:** the suite passes and covers every router.

### T8. Stop blocking the event loop with sync DB calls

**Why:** Many routes are `async def` but use the synchronous SQLAlchemy
`Session`. An `async def` route runs on the event loop, so every query
inside it blocks all other requests until it returns. A plain `def` route
runs in FastAPI's threadpool instead. This likely contributed to the kiosk
freeze described in the comment in `app/database.py`. CLAUDE.md's rule "Use
modern async/await patterns throughout" pushes agents toward this mistake.

**Depends on:** T7.

**Do:**
- In `app/routers/`, find every `async def` route that takes
  `db: Session = Depends(get_db)`. Counts at plan time: gallery about 10,
  recipes 8, public_square 8, dj 8, dj_alerts 6, videos 6, rsvp 3,
  fly_kills 3, dj_chat 3, dj_room 2.
- If the route doesn't `await` anything, change it to `def`.
- If it does await something (for example `await file.read()`, or a call
  into the dj stream watcher), keep it `async` and move the DB work into a
  sync helper called with `await run_in_threadpool(...)`
  (`from fastapi.concurrency import run_in_threadpool`). Watch out: a
  Session isn't thread-safe across concurrent use, so keep all of a
  request's DB work inside one helper call.
- Check helper modules (`app/*.py`) called from these routes the same way.
- In CLAUDE.md, replace "Use modern async/await patterns throughout" with:
  routes that use the sync DB session are plain `def`; use `async def` only
  when the route awaits real async I/O, and push DB work to the threadpool
  there.
- Update `pi/docs/architecture.md` if it describes the request model.

**Verify:** the T7 suite passes. `ruff check pi/` is clean. Grep confirms
that no `async def` route with a `Depends(get_db)` parameter runs `db.`
calls directly.

**Done when:** the above, and Tyler has deployed it and done a quick check
of the gallery, kitchen and den pages (say so in the report).

### T9. Versioned schema migrations

**Why:** `init_db()` calls `create_all()`, which only creates missing
tables. Column changes are done by hand-run scripts
(`scripts/migrate_*.py`), and nothing records which ones have run.

**Depends on:** T7.

**Decision (already made):** a small built-in runner, not Alembic. The
project uses one SQLite file and simple additive changes, so a runner with
a version table is enough and keeps the existing style.

**Do:**
- Add an `app/migrations/` package: numbered modules
  (`m0001_<name>.py`), each with an `upgrade(conn)` function, plus a runner
  that keeps a `schema_version` table and applies pending migrations in
  order, in one transaction each.
- Call the runner from `init_db()`, after `create_all()`.
- Port the existing schema scripts (`migrate_add_display_order`,
  `migrate_add_kiln_firing_name`, `migrate_drop_alert_confirmation`) into
  migrations 0001 to 0003. **Each one must check whether the change is
  already applied**, because the production DB already has them. Read
  `migrate_photos.py`: if it's a one-time data move rather than a schema
  change, leave it alone and say so.
- Delete the ported scripts.
- Document the workflow ("to change a column: add the model change plus a
  new migration") in `pi/docs/architecture.md`.

**Verify:** the T7 suite passes. Add a test that runs the migrations
twice on a fresh DB, and on a DB built with the old columns, and confirms
both work.

**Done when:** the above. Tell Tyler to back up the DB file on the Pi
before the first deploy.

### T10. Split `models.py` and `schemas.py` by feature

**Why:** `app/schemas.py` (about 1,240 lines) and `app/models.py` (about
890 lines) hold every feature. The "read the whole file before editing"
rule means every small backend change loads both.

**Depends on:** T7. Do it after T8 and T9 if they're in progress, to avoid
conflicts.

**Do:**
- Turn each into a package (`app/models/`, `app/schemas/`) with one module
  per feature area that matches the routers (gallery, videos,
  public_square, recipes, kiln, dj, events, and so on), plus a
  `common.py` for anything shared.
- `__init__.py` re-exports every name, so `from app.models import X` and
  `from app.schemas import X` keep working everywhere unchanged.
- Make sure every model module is imported before `create_all()` runs.
  Re-exporting through `__init__` handles that; confirm it.
- This is a pure move: no renames, no logic changes.

**Verify:** the T7 suite passes. `ruff check pi/` is clean. Check the
table list with
`python -c "from app.database import Base; import app.models; print(sorted(Base.metadata.tables))"`;
it should be identical before and after.

**Done when:** the above.

---

## Phase 3: Frontend

Everything here is under `website/`. After each task: `npx tsc --noEmit`,
`npx eslint` (0 errors) and `npm run build` must pass. List the pages
Tyler should click through in `npm run dev`.

### T11. Shared fetch helper

**Why:** Every API module has its own fetch-and-error helper:
`adminRequest` / `failureReason` (`app/admin/adminApi.ts`), `getKiln`
(`app/kiln/kilnApi.ts`), `journalRequest` / `sendJson`
(`app/kiln/kilnJournalApi.ts`), `readTally` (`app/flies/flyKillsApi.ts`),
`fetchMonitorState` (`app/monitor/monitorApi.ts`), and `fetchDjJson`,
`chatSendFailure`, `roomFailure`, `alertsFailure`
(`app/opium-den/djApi.ts`).

**Do:**
- Read all of them. Add `lib/http.ts` with a small set of functions that
  covers what they share. Likely: `fetchJson<T>(url, init, action)` that
  throws an `ApiError` (status plus a readable message built from the
  backend's `detail`) and a matching helper for requests with no response
  body. Keep it minimal.
- Migrate those modules to use it. Feature-specific behavior stays in its
  module: admin's 401 handling, `ChatNameTakenError`, the kiln journal
  token.
- The error messages users see must stay as specific as they are now.

**Done when:** no API module has its own response-to-error parsing that
`lib/http.ts` could do.

### T12. Move inline fetches into feature API modules

**Why:** Some features fetch through an `*Api.ts` module, while others call
`fetch` straight from components. That mixes data access into UI code and
spreads every endpoint's details across files.

**Depends on:** T11.

**Do:** for each feature below, create or extend an `app/<feature>/<feature>Api.ts`
next to the existing ones, move the fetch calls into typed functions that
use `lib/http.ts`, and have the components call those:
- gallery: `app/gallery/page.tsx`, `app/gallery/people/[category]/page.tsx`,
  `app/display/PhotoPanel.tsx`, `app/garden/page.tsx` (its gallery and
  video fetches)
- public square: `app/public-square/page.tsx`,
  `app/public-square/thread/page.tsx`
- kitchen: `components/kitchen/RecipeBrowser.tsx`, `AddRecipeModal.tsx`,
  `RecipeDetailModal.tsx`
- events: `components/EventRsvpForm.tsx`

Shared types (Gallery, Photo, Video) go in the API module and get imported
from there. Remove duplicated type definitions you find along the way.

Out of scope: the display kiosk's `SURFCAM_AGENT_URL` calls, the static
JSON fetches (Pac-Tyler datasets, disco music) and `BikeQuiver`. Those
aren't calls to the backend API.

**Done when:** none of the listed files calls `fetch` directly.

### T13. Consolidate polling

**Why:** There are two polling hooks. `lib/usePoll.ts` returns data and
error, and `lib/usePolling.ts` just runs a task on an interval. Some
components and hooks also roll their own `setInterval` polling
(`lib/useFlyKills.ts` is one).

**Do:**
- Find every `setInterval` that's polling the network. Leave clocks,
  animations and timers alone.
- Move each one onto `usePoll`. If a caller genuinely needs the "just run
  a task" form, keep that as one exported variant in the same file. Delete
  `usePolling.ts` once nothing imports it.
- Keep the existing behavior: skip ticks while the tab is hidden, and keep
  the last good data on error.

**Done when:** network polling goes through a single hook module.

### T14. Feature code co-location

**Why:** Feature code is scattered. DJ code lives in
`app/opium-den/djApi.ts`, in `components/opium-den/`, and in eight hooks in
`lib/`. Meanwhile kiln already keeps its hooks with its components
(`components/kiln/useFiringJournal.ts`). `lib/` should be generic code only.

**Convention (already decided):**
- `lib/`: cross-feature, generic code only (http/api, usePoll, useNow,
  useLongPress, useScrub, useStickToBottom, seededRandom, abortableDelay,
  siteMetadata).
- `app/<feature>/<feature>Api.ts`: that feature's backend calls (already
  the pattern).
- `components/<feature>/`: that feature's components **and hooks**.

**Do:**
- Move the feature hooks out of `lib/`: `useDjChat`, `useDjLive`,
  `useDjRoom`, `useDjSetReplay`, `useDjSetTraces`, `useDjStream`,
  `useRoomLook` and `useAudioPlayer` go to `components/opium-den/`;
  `useFlyKills` goes to `components/flies/`; `useKilnFiring` goes to
  `components/kiln/`; `useMonitor` goes to `components/monitor/`. Update
  every import.
- `app/opium-den/djApi.ts` imports `useAudioPlayer`. An API module
  shouldn't depend on a hook. Find what it uses (probably a type) and
  restructure so the dependency goes the other way.
- Write `website/docs/CONVENTIONS.md` (short): the folder convention above,
  where new features' files go, and that `lib/` is generic only. Link it
  from CLAUDE.md's Website coding standards.

**Done when:** `lib/` holds only generic code and the convention is
documented.

### T15. Split `PacTylerMapClient.tsx`

**Why:** At about 1,500 lines it's the largest file in the repo.

**Do:**
- Read it all, plus `website/docs/PAC_TYLER_GUIDE.md`.
- Move it into `components/pac-tyler/`. The shell component stays the
  entry point, and the chart components (`MonthlyDistanceChart` and the
  others), the data loading and parsing, the map layer setup and the pure
  helpers (`buildChartPoints`, `buildChartPath` and so on) each go in their
  own file.
- Move `PacTylerMap.tsx` and `PacTylerCoverage.tsx` in with it if they're
  pac-tyler only, and update imports.
- A pure move with no behavior change. Keep the `next/dynamic` /
  no-SSR boundary that Leaflet needs exactly as it is.

**Done when:** no file in the folder is over about 400 lines, and the
build passes. Tyler should check `/pac-tyler` in the browser (say so).

### T16. Unit tests for pure frontend logic

**Why:** Some frontend logic is pure and easy to break silently:
`lib/pacTylerCoverage.ts`, `app/console/simBpmEngine.ts`, the pure parts of
`app/display/kioskControl.ts`, and the pac-tyler helpers from T15.

**Do:**
- Add vitest as a dev dependency, plus a `test` script in `package.json`.
- Write focused tests for the pure functions in the files above. If a
  function is hard to test because it's tangled with DOM or fetch code,
  note it rather than refactoring it.
- Add `npm test` to the build job in `deploy.yml`, before the build step.

**Done when:** `npm test` passes locally and runs in CI.

---

## Phase 4: Needs Tyler

### T17. Get unused large media out of the repo

**Why:** About 306MB of media is tracked and `.git` is 1.8GB. Some of it
seems unused:
- `website/public/audio/01 Tezeta.mp3` through `09 ...mp3`, about 120MB.
  These are copyrighted album tracks in a public repo, which the
  `input/` policy in CLAUDE.md exists to prevent. No reference to them was
  found.
- `website/public/video/jordan.mp4`, about 27MB. No reference to it was
  found.

**Agent part:**
- Grep `website/` thoroughly (including `data/`, the docs, and any built
  path strings) to confirm each file is unreferenced.
- Move the confirmed-unused files to `input/<feature>/`, which is
  gitignored. Don't delete them.
- List every other tracked media file over 10MB with where it's used, as
  candidates for serving from the Pi's `/videos` API instead.

**Tyler part:**
- Commit the removal.
- Removing files from HEAD doesn't remove them from git history, so the
  tracks stay downloadable from old commits. Purging them means rewriting
  history (`git filter-repo`) and force-pushing. That's Tyler's call, and
  not an agent task.

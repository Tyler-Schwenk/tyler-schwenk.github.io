# Frontend Conventions

Where code goes in `website/`, so a feature's files can be found together.

## Folders

| Folder | What goes there |
|--------|-----------------|
| `lib/` | Generic code any feature can use, and nothing feature-specific: `api.ts` (`API_BASE` and media URLs), `http.ts` (fetch and error helpers), `usePoll.ts`, `useNow`, `useLongPress`, `useScrub`, `useStickToBottom`, `useAdminAuth`, `seededRandom`, `abortableDelay`, `siteMetadata`, `pacTylerCoverage` |
| `app/<feature>/` | The feature's route files, plus `<feature>Api.ts`: its backend types and calls |
| `components/<feature>/` | The feature's components **and hooks** (`useDjChat`, `useKilnFiring`, and so on) |

A new feature gets its calls in `app/<feature>/<feature>Api.ts` and everything else it renders or
hooks up in `components/<feature>/`. If a hook or helper starts being used by a second feature
and doesn't mention either one, move it to `lib/`.

## Talking to the backend

- Components and hooks never call `fetch` directly. They call functions from the feature's
  `*Api.ts`, which build on `lib/http.ts`.
- `lib/http.ts` turns failures into an `ApiError` (`status` is the HTTP status, or `0` when
  nothing answered) with a message ready to show: the backend's `detail` when it gave one,
  else `HTTP <status>`.
  - `fetchJson` for a plain read, `readJson` / `ensureOk` for a response you already have.
  - `sendRequest` for a dead connection only; you check the status yourself.
  - `submitRequest` for a form submit: the rate limit text, the backend's reason, or a
    fallback, all worded for a visitor.
- Feature rules stay in the feature's api module: the admin login logging out on a 401
  (`app/admin/adminApi.ts`), `ChatNameTakenError` for a 403 in the DJ chat, the kiln journal's
  token.
- Types for a backend object live in that feature's api module and get imported from there,
  not redefined per page.

## Polling

Network polling goes through `lib/usePoll.ts`:

- `usePoll(fetcher, intervalMs)` holds the data and the last error, skips ticks while the tab is
  hidden, and keeps the last good data when a fetch fails.
- `usePollTask(task, intervalMs, key)` is the same schedule for a caller that keeps its own
  state, like a reload function.

Clocks, countdowns and animations use their own timers. A hook that sends something on a timer
(the DJ room's check-in) isn't polling and manages its own interval.

## Tests

Pure logic gets vitest tests next to it (`*.test.ts`); run them with `npm test` from `website/`. CI runs them before the build. Code tangled with the DOM or `fetch` isn't tested; pull the pure part out first. `app/console/simBpmEngine.ts` is one of those: it runs on timers and audio playback, so it has no tests yet.

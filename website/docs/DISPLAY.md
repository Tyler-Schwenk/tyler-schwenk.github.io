# Display Page Documentation

## Overview

`/display` is a full-screen kiosk page, not a normal site page — it has no navigation
or footer and isn't linked from anywhere on the public site. It's meant to be opened in
a kiosk browser on the always-on screens (see `pi/docs/services/display-kiosk.md` for
displaytop, the laptop that runs them) and rotates through a fixed list of "panels," each
a self-contained view.

Only the currently-active panel is mounted. Switching panels unmounts the previous one,
so its polling/timers stop automatically — an inactive panel costs nothing.

---

## Architecture

### Files

| File | Purpose |
|------|---------|
| `website/app/display/page.tsx` | The kiosk page: replays the key log, picks this screen's side from `?screen=`, prepares the next panel, hands over to trash night |
| `website/app/display/displayRotation.tsx` | What each screen shows for a control state: pairs each slot with its panels (`FIXED_SLOT_PANELS`, cam slots), picks the current slot and bpm view (`pickSlots`), renders one screen (`DisplayScreen`). Shared with the console page |
| `website/app/display/displayEnvironment.tsx` | Where panels get what only exists on displaytop (bpm stream, surf conditions, the surf cam player, preset reporting); defaults to the agents, the console page swaps in a simulation (see "Running Elsewhere") |
| `website/app/display/displayConfig.ts` | What the display shows, with no panels in it: `ROTATION_SLOTS`, `BPM_VIEW_INFO`, `SHORTCUTS`, `CONTROL_CONFIG`, `PANEL_ROTATE_INTERVAL_MS`, and `describeDisplay` (the state in words). Shared with the admin page's remote |
| `website/app/display/layout.tsx` | Turns off page scrolling for `/display` (every panel is a fixed full-screen layer; without it the kiosk browser can show scrollbars) |
| `website/app/display/kioskControl.ts` | Keyboard control: the key-log state machine both pages (and the admin remote) replay (`replayControl`), the generic agent long-poll hook (`useAgentLongPoll`) and the key log's (`useControlLog`) |
| `website/app/display/ControlOverlay.tsx` | The shortcut menu and the top-right "held" indicator |
| `website/app/display/useClockSlot.ts` | Wall-clock slot hook shared by the rotation and the photo slideshow |
| `website/app/display/PhotoPanel.tsx` | Full-bleed rotating slideshow of every public gallery's photos (`staggered` changes half a beat later) |
| `website/app/display/MallardPanel.tsx` | Current mallard count with a canvas-animated duck background, one duck per mallard |
| `website/app/display/mallardApi.ts` | Types for `GET /mallard-count`, and `fetchMallardState` |
| `website/app/display/useMallardCount.ts` | The live count (one shared long-poll per page), the number ticking with the quacks, and the takeover |
| `website/app/display/mallardCelebration.ts` | Where a celebration's at: the count to show, the next quack (tested) |
| `website/app/display/useStillBefore.ts` | Re-renders when a moment passes; the trash and mallard takeovers end with it |
| `website/app/display/MonitorPanels.tsx` | System monitor: every machine in full on the monitor, their cpu, memory and temperature big on the laptop screen (see `MONITOR.md`) |
| `website/app/display/FlyTotalPanel.tsx` | The house's total fly kills, for the top screen (the bottom screen reuses `FlyKillCounter` from `/flies`, see "Fly Kill Count") |
| `website/app/display/SurfCamPanel.tsx` | Live surf cam; asks the surfcam agent on displaytop to play it (see "Surf Cams") |
| `website/app/display/SurfConditionsPanel.tsx` | Waves, wind (compass dials) and tide for a cam's spot, shown on the top screen while the cam plays below |
| `website/app/display/TideGraph.tsx` | The tide chart on the conditions panel: predicted curve, measured line, now marker, highs/lows |
| `website/app/display/surfCams.ts` | Client for the surfcam agent (`prepareSurfCam`, `showSurfCam`, `stopSurfCam`, `fetchSurfConditions`) and the `SurfCamId` list |
| `website/app/display/BpmPanel.tsx` | Bpm mode's slot (key only, never rotated): `BPM_VIEWS` (each view's info paired with its component), holds the bpm agent's stream open, picks what this screen shows |
| `website/app/display/BpmVisualizer.tsx` | View 1, spectrum bars: mirrored bars that rise and fall with the music and pulse on the beat |
| `website/app/display/BpmCalibration.tsx` | View 2, calibration: spectrogram, onset curve with detected beats, level meter, tempo scores, beat flash |
| `website/app/display/BpmHalo.tsx` | View 3, halo: turning ring of spectrum spokes round a bass-driven core, light trails, sparks on each beat |
| `website/app/display/BpmDjView.tsx` | View 4, dj meters: low/mid/high meters in dB, beat counter, three-band scrolling waveform with beat grid |
| `website/app/display/DancingCat.tsx` | The dancers view's cat: a sprite sheet of a nodding loop, its frame driven by the beat so each nod lands on one |
| `website/app/display/BpmDancers.tsx` | View 6, dancers: the disco flier's peanuts kids and 70s dance clips in random order, a bar each, clips for as many bars as they hold, sped up or slowed to dance on the live beat |
| `website/app/display/dancerSync.ts` | The math that holds a clip on the live beat: half/same/double time choice, where in the clip it should be, the playback rate that gets it there |
| `website/data/dancerBeats.json` | Each clip's own tempo and first beat, written by `website/scripts/analyze_dancer_beats.py` |
| `website/app/display/BpmMilkdrop.tsx` | View 5, milkdrop: all ~395 MilkDrop presets via butterchurn (WebGL), fed the agent's raw waveform, a new preset every 32 beats or by hand with ] / [ |
| `website/app/display/milkdropPresets.ts` | Loads and merges the four preset packs (`loadPresetLibrary`) and gives the fixed sorted order (`sortedPresetNames`) that `preset-<n>` keys index; shared with the admin remote's preset browser |
| `website/app/display/butterchurn.d.ts` | Minimal types for the `butterchurn` and `butterchurn-presets` packages |
| `website/app/display/BpmReadout.tsx` | The tempo over a beat-pulsing ring and the bottom view's name, for the top screen when the remote picks "tempo" |
| `website/app/display/bpmAgent.ts` | Client for the bpm agent on displaytop (`connectBpmAgent`, and `useBpmStream`, which takes any `BpmConnector`) plus helpers the views share (beat phase/pulse/counting, band ranges, beat grid, time axis) |
| `website/app/display/spectrumLevels.ts` | Rise-and-fall spectrum levels with peak caps and auto gain, shared by the bars and halo views |
| `website/app/display/useCanvasLoop.ts` | Full-panel canvas + `requestAnimationFrame` loop hook, used by the bpm views; `watchCanvasContainer` sizes a canvas to the panel it fills |
| `website/app/display/TrashPanel.tsx` | Trash night takeover: the alert (trash and the day's line below, "press any key" on top) and the happy cormorant after |
| `website/app/display/trashTakeover.ts` | Client for the agent's trash status (`useTrashTakeover`, `confirmTrash`) |
| `website/app/display/trashPhrases.ts` | Everything the trash screens say, including the weekly alert lines and the thanks lines |
| `website/app/display/PlaceholderPanel.tsx` | Generic "Coming Soon: {name}" stand-in, reused as new panels get built |

### Adding a Panel

1. Build the panel as its own component in `website/app/display/`, following
   `MallardPanel.tsx` as a template: fetch its own data, manage its own polling, render
   `fixed inset-0` full-bleed.
2. Add a slot to `ROTATION_SLOTS` in `displayConfig.ts` (id and the name the remote shows),
   and its panels to `FIXED_SLOT_PANELS` in `displayRotation.tsx`, saying what each screen shows during
   it (or put it on one side of an existing slot).
3. If it's slow to start, give its panel entry a `prepare` hook (see below).

### Screens and Rotation

The kiosk runs one browser per screen and opens this page as `/display?screen=primary`
on the screen surf cams play on (the external monitor, below) and
`/display?screen=secondary` on the other (the laptop's own screen, on top). A lone
screen gets `?screen=solo`, which shows the primary side plus the keyboard overlay; no
param means solo too, so opening `/display` in a normal browser shows the full thing.

The two screens are coordinated: `ROTATION_SLOTS` is a list of slots, and each slot says what
both screens show at the same time:

| Slot | Primary (monitor, below) | Secondary (laptop, top) |
|------|--------------------------|-------------------------|
| photos | photos | photos, staggered |
| mallards | photos (carries on) | mallard count |
| flies (fly season only) | the `/flies` scoreboard and pile | total fly kills |
| monitor | every machine in full: cpu, memory, temperature, details, disks | every machine's cpu, memory and temperature, big, with their last half hour |
| each of the five cams | the live cam | that spot's waves, wind and tide |

Bpm mode is a slot too, but it's not in `ROTATION_SLOTS`: it only comes up from its key (`b`,
below), since it keeps the mic recording while it's on screen. It has its own views (see
"BPM Visualizer"): visuals on both screens by default, or the tempo on top (see "Top screen").

The active slot comes from the wall clock, not a timer chain (`useClockSlot.ts`): time
is cut into `PANEL_ROTATE_INTERVAL_MS` slots counted from the epoch, and slot `n` is
`ROTATION_SLOTS[n % ROTATION_SLOTS.length]`. Both screens share the laptop's clock, so they switch at
the same instant and stay paired, and a reloaded page lands straight on the current slot.
The keyboard can change this (below); with no keys pressed it's exactly this.

Only the primary side of a cam slot talks to the agent's player: mpv plays on the primary
screen, so exactly one page may send it `show`/`stop`, or the two pages would start and
kill each other's video. The secondary side only reads conditions.

**Staggered photos:** each screen shuffles the photo list on its own, so they show
different photos. Both change every `PHOTO_ROTATE_INTERVAL_MS` on wall-clock boundaries,
but the secondary (`<PhotoPanel staggered />`) is offset by half an interval, so the
screens take turns: one changes, then the other, at even spacing. The primary photo
panel renders identically in the photos and mallards slots, so React keeps it mounted
across them and the slideshow carries on without reloading.

### Keyboard Control

The laptop's keyboard drives the display. Every key works from anywhere (no need to open
the menu first); tab just shows the list on the top screen.

| Key | Does |
|-----|------|
| `tab` | open/close the shortcut menu |
| `1` | hold the photos: both screens stop on the photo they're showing |
| `2` | hold the mallard counter |
| `9` | hold the fly kill count (the digit after the last cam; fly season only) |
| `3` | rotate through the surf cams only (from the first) |
| `4`-`8` | hold one cam (in `SURF_CAMS` order: PB, La Jolla Shores, Scripps, Scripps underwater, Moonlight) |
| `b` | bpm mode, cycling through its views (keys inside it below) |
| `]` / `[` | next / previous, and hold there: the next photo while photos are held, otherwise the next slot (photos, mallards, flies, monitor, each cam) from wherever it was; backspace resumes the rotation |
| `backspace` | back one step: closes the menu if it's open, else ends the hold or cam-only rotation |
| `esc` | straight back to the standard display |

A hold (including one from `]`/`[`), the cam-only rotation or bpm mode shows a small indicator in the top right of the top
screen ("held" / "surf cams only" / "bpm" / "bpm, held", "backspace to return"); in bpm mode only while the top
screen shows the tempo, so it never sits on the visuals. Everything goes back to the
standard rotation when the overnight sleep starts.

**How it works:** xbindkeys on displaytop grabs those keys system-wide (so they work even
while mpv has focus) and posts each press to the surfcam agent, which keeps a log of the
presses since the last reset (`pi/services/surfcam-agent/kiosk_control.py`). Each page
long-polls `GET /control/log` and replays the whole log through `replayControl` in
`kioskControl.ts`, a pure state machine, so both screens always agree, and a page that
reloads (or opens mid-day) replays the log and lands in the same place. The log is
cleared by `kiosk-run.sh` when the sleep window starts, and by an agent restart.

The rotation's position is an anchor (`anchorMs`, `anchorIndex`): at `anchorMs` it's on
item `anchorIndex` of its list (all slots, or just the cams) and moves on one per
interval. With no keys pressed the anchor is (0, 0), i.e. the plain wall clock; starting the
cam-only rotation anchors it at the press so it begins on the first cam. Bpm mode's cycling
uses the same anchor to count its views, anchored at the press that started it. A photo hold freezes each `PhotoPanel` on the photo its own clock
slot gave at the moment `1` was pressed.

Inside bpm mode the keys work on its views instead (the tab menu lists them):

| Key | Does |
|-----|------|
| `1`-`6` | hold that view (in `BPM_VIEWS` order: spectrum bars, calibration, halo, dj meters, milkdrop, dancers); other digits do nothing |
| `]` / `[` | next / previous view, and hold there. On milkdrop: next / previous preset instead, holding the view and the preset |
| `b` | back to cycling, from the view that's up |
| `-` / `=` | move the beat earlier / later on screen by 10 ms (calibration, see "BPM Visualizer") |
| `backspace` | from a held preset back to presets moving on by themselves; from a held view back to cycling; from cycling out of bpm mode |
| `esc` | straight back to the standard display |

`-` and `=` are the exception to the key log: xbindkeys posts them straight to the bpm
agent (`POST /offset/earlier|later` on port 8766), since the offset is the agent's
setting, not display state. The agent ignores them unless bpm mode is up.

To add a shortcut, add an entry to `SHORTCUTS` in `displayConfig.ts` (a free key; the kiosk grabs
1-9 and b). It shows up on the admin remote by itself. A new kind of action needs a case in `kioskControl.ts`. New physical
keys need adding to `CONTROL_KEYS` in both `setup-displaytop.sh` and `kiosk_control.py`, and to
`DisplayKey` in the website backend's `app/schemas/display.py` for the remote to send them.

### Remote Control (admin page)

The admin page's Display tab (`website/docs/ADMIN.md`) presses the same keys from a phone
or laptop anywhere, plus some keys with no physical counterpart:

| Key | Does |
|-----|------|
| `preset-<n>` | jump to milkdrop preset n (an index into `sortedPresetNames`) and hold it (`PresetControl.jump`, with `jumps` counting jumps so a repeat still registers) |
| `preset-next` / `preset-prev` | step the presets and hold, like `]` / `[` on milkdrop, but whichever screen milkdrop is on |
| `preset-hold` / `preset-auto` | hold the preset that's up / let presets move on by themselves again |
| `top-same`, `top-tempo`, `top-<n>` | what the top screen shows in bpm mode (see "Top screen" under "BPM Visualizer"); ignored outside it |
| `dancers-cat` / `dancers-auto` | keep the dancers view on the cat (`BpmMode.catHeld`) / let the dancers take turns again. Holding the cat puts the bottom screen on dancers if neither screen has them, entering bpm mode if needed (`holdCat`). The hold survives backspace and `b` (cycling again) and ends on leaving bpm mode |

A preset key with no milkdrop on either screen holds the bottom screen on milkdrop first,
entering bpm mode if needed (`changePresets`). Backspace lets presets move on again, as after `]`. Its presses go through the website backend to the surfcam agent,
which adds them to the same key log, so to the pages they're no different from the
keyboard: both screens replay them, the overlay shows "held" and so on. The agent also
sends the log back up, and the remote replays it through `replayControl` to show what's on
screen. See `pi/services/surfcam-agent/README.md` ("Remote control").

### Preparing Panels Ahead of Time

A panel entry can define `prepare()`. The rotation controller calls it
`PANEL_PREPARE_LEAD_MS` before that panel is due on screen, so slow-starting content
(a live video stream) loads in the background and appears already running. Panels
without `prepare` are unaffected. Right now only surf cams use it.

Panels not yet built are listed in a comment at the top of `page.tsx` rather than kept
in the active rotation with `PlaceholderPanel` — add a panel to a list (optionally
with `PlaceholderPanel` first as a stub) once it's actually being worked on.

### Planned Panels (not yet built)

- MTS trolley info
- Pac-Tyler bike map

### Running Elsewhere

The panels also run on the console page (`website/docs/CONSOLE.md`), inside simulated
screens. Two rules keep that working:

- **Size from the panel, not the window.** Panels fill their screen with `fixed inset-0`;
  on the console, each screen is a transformed box, which becomes the containing block for
  fixed children. Canvases size themselves from the element they fill
  (`watchCanvasContainer`), never `window.innerWidth`/`innerHeight`, and layout avoids
  `vw`/`vh` (only `TrashPanel` uses them, and the console doesn't show it)
- **Reach the agents through the environment.** Anything that talks to displaytop goes
  through `useDisplayEnvironment()` (`displayEnvironment.tsx`), so the console can swap in
  its simulation. The key log and trash status are the kiosk page's own, not the panels'

## Trash Night

Every Thursday evening fart-pi's trash reminder nags the house in Matt's voice until
someone confirms the trash is out (`pi/docs/services/trash-reminder.md`). The display
joins in, and it overrides everything: holds, bpm mode, the menu, all of it.

- **Alert** (while fart-pi is reminding): the primary screen (monitor, below) shows the
  trash with "It's trash day!" and a line about Matt or the cormorant; the secondary
  (laptop, on top) says to press any key on the keyboard below. A lone screen shows the
  alert with the instruction under it
- **Any key confirms.** The keys xbindkeys grabs go to the surfcam agent, which confirms
  with them instead of logging them while the takeover is up. Every other key reaches
  whichever browser window has focus, where `TrashPanel` posts `POST /trash/done` itself
- **Thanks**: for 10 s after a confirmation (from the kiosk or fart-pi's own button), both
  screens show the happy cormorant with a thanks line, then the rotation comes back where
  the clock says it should be

`page.tsx` checks `useTrashTakeover()` before anything else and renders `TrashPanel` in
place of the slot, so the slot's panels unmount (a surf cam stops, bpm mode lets go of
the mic) and nothing gets `prepare`d. The key log isn't touched, so a hold set before
trash time is still there after.

The status comes from the agent's `GET /trash?after=<version>` long-poll (shape in
`pi/services/surfcam-agent/README.md`), through the same `useAgentLongPoll` hook as the key
log. The thanks end time is the agent's `thanks_until_ms`; the page re-renders when it
passes.

**What it says** is all in `trashPhrases.ts`. The alert line is picked by the week
(`useClockSlot` with a week-long interval: epoch weeks turn over Wednesday afternoon in
California, so it stays put all Thursday evening and moves on next week), cycling through
the list. The thanks line is picked from `thanks_until_ms`, so both screens show the same
one. Add or reword lines freely.

The images are `website/public/images/display/trash.avif` and `cormorant.png`.

## Mallard Count

The count comes from `${API_BASE}/mallard-count`. The backend polls `api.traderoutes.cards`
itself every 10 s, since that site sends no CORS headers, so a browser can't read it directly.
The page long-polls the endpoint (`useMallardCount.ts`): one request held open per page, shared
by everything that reads the count, and answered the moment it changes.

The panel draws one drifting duck per mallard (a safety cap of 5000, `MAX_RENDERED_DUCKS`), all
on one canvas from one pre-rendered sprite, which displaytop handles easily at about a thousand.

**The takeover.** When the count goes up, the backend quacks once per new mallard on the big
speakers and announces a celebration (`pi/docs/services/mallard-quacks.md`). Both screens drop
whatever they're showing for `MallardPanel`. The number holds at the old count through the
2.5 s lead-in, then steps up with each quack, a new duck joining the flock with each step, under
"+N new mallards!". It holds the final number for 4 s, then the screens go back. Like trash
night, nothing's prepared and the keyboard overlay is hidden while it's up, and the rotation
carries on underneath on the clock. Trash night wins if both happen at once. Times come from
the backend's clock, corrected by the offset each answer measures, so the steps land on the
quacks. The console page shows the live count but doesn't take over.

## Fly Kill Count

The flies slot is only there in fly season: `FLY_SEASON` in `displayConfig.ts` puts it in the
rotation and gives it its shortcut, and the console page's flies tab follows it. It's off over
winter, when there are no flies to kill.

The flies slot shows the house fly kill count (`website/docs/FLIES.md`). The bottom screen
is the `/flies` scene itself, `<FlyKillCounter display />`: the scoreboard on the wall and
the pile on the floor, with no buttons and no error line (it keeps the last tally and
retries). The top screen is `FlyTotalPanel`, just the total on the same wall, centered at
`TOTAL_CENTER_FROM_TOP_PCT` (40%) instead of the middle, since the bottom of the laptop
screen is partly blocked. Both poll `GET /fly-kills` through `useFlyKills`, so a kill
logged on a phone drops onto the pile within 15 s.

The display styles (`.displayRoom` and below in `flies.module.css`) are all in px: the
panels render at the screens' native resolution, and on the console page inside a box that
size, where viewport units would measure the browser window instead. A pile taller than
the floor climbs up over the wall rather than pushing the scoreboard off screen.

## Surf Cams

Live cams (Pacific Beach, La Jolla Shores, Scripps Pier above and below water, Moonlight
Beach in Encinitas) are normal rotation entries, but the video isn't played by the page.
The streams are from HDOnTap and Surfline's free cams, which both block playback from
other sites' pages, so a small agent on displaytop plays them in mpv fullscreen on top
of Chrome (`pi/services/surfcam-agent/README.md`, which also lists the cams and how to
add one).

`SurfCamPanel` calls the agent's `show` on mount and `stop` on unmount; the rotation's
`prepare` hook calls `prepare` a few seconds earlier, which starts mpv paused and
minimized so it's already buffered when the panel comes up. The stream therefore runs a
few seconds behind real time, which is fine for ambient viewing.

While a cam shows, the agent draws an overlay on the video (place name, waves, wind,
tide; readings from somewhere other than the cam are tagged with where they came from).
That lives entirely in the agent -- see `pi/services/surfcam-agent/README.md`.

The video plays on the external monitor, which the kiosk makes primary (see
`pi/docs/services/display-kiosk.md`). Meanwhile the laptop screen above shows
`SurfConditionsPanel` for the same cam, reading `GET /cams/<cam>/conditions` from the
agent: the same cached readings as the overlay, as structured json (shape in the agent
README; the data sources are explained there too). Waves and wind each get a compass dial
(north up) with an arrow pointing the way the waves/wind are heading, next to the compass
name and degrees they come from (`from WSW 248°`) and a grey note saying where the
reading is from (CDIP nearshore nowcast, measured at Scripps Pier, or forecast model).
The tide shows its height now and next high/low beside `TideGraph`, a normal tide chart
across the past 12 h and next 24 h: the predicted curve (blue, filled), the gauge's
measured water level over the past (white), a dashed "now" line, and each high/low
labelled with its height and time. The measured line often sits off the prediction;
that's real (surge, swell setup), and it's why the height now uses the measurement.

The page talks to the agent at `http://127.0.0.1:8765`, which only exists on displaytop.
Anywhere else the panel just shows "surfcam agent unreachable". Cam ids in
`SurfCamId` must match `CAMS` in the agent.

## BPM Visualizer

A USB mic on displaytop listens to whatever's playing in the room, and the bpm agent
(`pi/services/bpm-agent/README.md`) finds its beat and streams it to the page. It's only
shown from the `b` key, and the mic only records while it's up: `BpmPanel` holds the
agent's event stream (`GET http://127.0.0.1:8766/stream`) open while mounted, and the
agent starts recording when the first page connects and stops a few seconds after the
last one leaves.

Both screens render `BpmPanel`, so both hold the stream. The primary screen (the monitor,
below) shows the current view; the secondary (the laptop, on top) shows whatever the top
screen is set to (below). The views, in `BPM_VIEWS` order:

| # | View | What it shows |
|---|------|---------------|
| 1 | spectrum bars (`BpmVisualizer`) | 64 bands as bars mirrored out from the centre (bass in the middle), jumping up with the music and falling back under gravity with slower peak caps. On each beat the bars kick taller and brighter, a glow flashes behind them, and the colours step round |
| 2 | calibration (`BpmCalibration`) | What the agent hears (below); the readout adds the calibration keys |
| 3 | halo (`BpmHalo`) | A slowly turning ring of spectrum spokes round a glowing core that swells with the bass, drawn with light trails. Each beat throws a burst of sparks outward, kicks the spin and steps the colours |
| 4 | dj meters (`BpmDjView`) | The room split like a mixer's three-band EQ (low < 250 Hz, mid to 2.5 kHz, high above): a meter per band in dB with peak hold, the tempo with a four-beat counter and phase bar, and a scrolling three-band waveform (blue lows, orange mids, white highs, like CDJ waveforms) under the detected beat grid |
| 5 | milkdrop (`BpmMilkdrop`) | MilkDrop presets (below) |
| 6 | dancers (`BpmDancers`) | One dancer at a time on the flier's night sky, a new random one on each change (never the same twice in a row): the peanuts kids from the disco flier (`DANCERS` in `components/disco/constants.ts`) 70s dance floor clips and a nodding cat (below). A kid stays up for a bar (4 beats), the cat for 4; a clip plays from its first beat for as many whole bars as it holds at the current tempo (at least one, going round again if it runs out), so every change lands on a bar line, and its speed is steered so its dancers hit the live beat (see Dancers below). With no beat, a stand-in beat every 2 s keeps it going (an 8 s bar). Both screens shuffle the dancers with the same seed (the minute the view opened) and split them in half, the bottom screen drawing from one half and the top from the other, so the two never match. While the remote holds the cat (`catHeld`) both screens show only the cat; the turns keep counting underneath, so letting go picks up where they'd got to |

Bpm mode starts cycling through them every `PANEL_ROTATE_INTERVAL_MS`, or holds one (keys
under "Keyboard Control"). `BpmPanel` is the same component whichever view is up, so
changing views doesn't drop the stream or make the tracker start over. The bars and halo
use auto gain (the loudest recent band is full height), so they work whatever the volume;
the dj meters don't, so they read like a level meter. The four-beat counter just counts
beats: it doesn't know where the bar's downbeat is.

To add a view, build it as a component taking `{ stream }` that draws through
`useCanvasLoop`, add its info to `BPM_VIEW_INFO` in `displayConfig.ts` and its component
to `BPM_VIEW_COMPONENTS` in `BpmPanel.tsx` (digits 1-9 can pick up to
nine views). A view that needs the raw audio sets `needsWaveform` (see MilkDrop).

**Dancers** (`BpmDancers`): the clips are in `website/public/video/disco/clips/` (16 clips plus the cat, ~29 MB,
720 px tall, 30 fps, h264 crf 26, no audio), all of a screen's half kept loaded with only the current one playing. Cut from gitignored `input/disco/`:

| Clip | Source |
|------|--------|
| `attire1..3.mp4` | `attire1..3.mp4` whole, cropped square clear of the news logo like the flier's attire clip (`crop=ih:ih:120:0`; `crop=1400:1400:150:50` for 2) |
| `soul-train-purple.mp4` | `soul train.mp4` 1.2-13.0 s |
| `soul-train-yellow-suits.mp4` | 33.0-39.2 s |
| `soul-train-splits.mp4` | 64.1-74.2 s |
| `soul-train-green-shirt.mp4` | 108.5-118.3 s |
| `soul-train-floor.mp4` | 118.6-125.9 s |
| `kid-dancing.mp4` | `kid_dancing.mp4` whole (one handheld shot of a kid in sunglasses at a club) |
| `john.mp4` | `john.mp4` whole (9 s) |
| `pulp3.mp4`, `pulp4.mp4` | `pulp3.mp4` (27 s) and `pulp4.mp4` (37 s) whole |
| `nathan.mp4` | `nathan.mp4` whole (20 s) |
| `crip-walk.mp4` | `crip_walk.mp4` whole (24 s) |
| `dawg.mp4` | `dawg.mp4` whole (12 s) |
| `viking.mp4` | `viking.mp4` whole (29 s), scaled down from 2042x1586 |
| `cat-head.webp` | Not a clip: frames 228-281 of `cat head.mp4` (four nods, ending where it started), each 640x464, tiled 9x6 into one webp (~320 KB) |

The cat (`DancingCat.tsx`) is drawn from that sprite sheet on a canvas, its frame picked from the beat clock: `NOD_FRAMES` holds the frame of each nod's lowest point, and between beats it runs from one nod's frame to the next, so every nod bottoms out on a beat whatever the tempo (with no beat, at the video's own pace, a nod every 450 ms).

**Beat sync**: every clip's source still has the song the dancers are dancing to, so `website/scripts/analyze_dancer_beats.py` reads the audio of each clip's stretch of its source, finds its tempo and first beat (librosa's beat tracker for a rough grid, then a fine search over tempo and phase onto the onset peaks; every clip holds a steady tempo, so a bpm and a first beat describe it) and writes them to `website/data/dancerBeats.json`. Playback does no audio work:

- A clip's turn starts on its first beat. The next clip is cued there (paused, already seeked) a turn ahead, so it starts without waiting on a seek.
- At the turn start it picks half, the same or double its beats per live beat, whichever keeps it closest to its own speed (a 79 bpm clip under 128 bpm music dances on every other beat at 0.81x). That's fixed for the turn.
- Every frame, beats into the turn (the beat count plus the phase) give where the clip should be; the playback rate is the tempo ratio plus a nudge that makes up any error in ~0.5 s, and an error over 0.25 s is fixed by a seek instead (a relock, or the clip going round again).
- With no beat (and for `attire1`, whose source is silent) a clip plays at its own speed, as before.

To add a clip: cut it as above, add it to `CLIP_NAMES` and to `CLIPS` in the script (same source and cut), and rerun the script (`pip install librosa` on a python it supports, ffmpeg on the path): `python website/scripts/analyze_dancer_beats.py`. Each soul train clip is one shot of the line.

**MilkDrop** (`BpmMilkdrop`): the Winamp visualizer's presets, run in WebGL 2 by
[butterchurn](https://github.com/jberg/butterchurn) with every preset from all four
`butterchurn-presets` packs: base, Extra, Extra2 and MD1, ~395 once the few that appear in
more than one pack are merged (both MIT, stable 2.x). MilkDrop presets react to the raw waveform,
not to bands, so this view's `BPM_VIEW_INFO` entry sets `needsWaveform`, and `BpmPanel` opens the
primary screen's stream with `?waveform=1`: the agent then also sends the latest 1024
samples with every hop. Butterchurn's `render({ audioLevels })` takes those directly, so
it's created without an AudioContext and the page never touches the mic (the agent stays
its only user). Switching to or from this view reopens the primary page's stream, which
the agent's grace period covers.

- A room mic is far quieter than the line-level audio MilkDrop expects, so the waveform
  gets an auto gain first (loudest recent sample scaled to ~80% of full scale, at most
  24x), or most presets' wave shapes would be flat lines
- Presets play in a shuffled order and blend into the next over 2.7 s, on a beat, every
  32 beats (or every 30 s with no beat). Each new preset's place in the order and name show
  in the corner for a few seconds
- `]` / `[` step through that order by hand (a quicker 1 s blend) and hold the preset, which
  then stays put with "held" in the corner until backspace. The admin remote can also jump
  straight to any preset by name (see "Remote Control"); the view finds it in its own
  shuffled order and carries on from there
- Each new preset is reported to the surfcam agent with the screen it's on
  (`reportPlayingPreset`, `POST /control/status`), and `null` when the view closes there, so
  the remote can show what's playing (the bottom screen's, if both run milkdrop)
- The key log only records how many steps (`PresetControl.step`), and the view moves by
  however much that changes, so the order itself is per page load and not shared. With
  milkdrop on both screens, each runs its own shuffle, so they show different presets and
  both move on a step; a jump puts both on the same one
- It draws at 1280 px wide (the height follows the screen's shape) and the browser scales
  that up, so the GPU isn't rendering 2560x1440 MilkDrop shaders all evening
- butterchurn and the four packs are their own chunks (~450 KB gzipped together), only
  fetched when the view opens. Parsed, the presets take ~10 MB of memory; only the one or
  two on screen are compiled into shaders

**Top screen:** bpm mode's state has a `top` (`BpmTopView` in `kioskControl.ts`) saying
what the secondary screen shows, picked from the admin remote (`top-*` keys, no physical
key):

| `top` | Top screen shows |
|-------|------------------|
| `"same"` (default) | the bottom screen's view, cycling with it |
| a view index | that view, held, whatever the bottom one does |
| `"tempo"` | `BpmReadout`: the tempo over a ring that pulses on the beat, the bottom view's name, and the calibration keys while calibrating |

It carries over `b` and backspace inside bpm mode, and goes back to `"same"` each time bpm
mode starts. The "bpm" indicator in the corner only shows over the tempo readout, never
over visuals. Milkdrop on both screens means two WebGL renders (each at 1280 px wide), which
is the heaviest thing the kiosk runs.

**Beat sync:** the agent runs on the same machine, so its beat times are on the page's
clock. Each `tempo` event gives a beat time (`beat_ms`, calibration offset already
applied) and the period; `beatPhase` in `bpmAgent.ts` works out where in the beat `now`
is, and `beatPulse` turns that into a 0-1 pulse that jumps to 1 on the beat and fades.
Every view draws from that, so they all pulse together. The agent smooths the beat
clock itself, so the page never sees it jump.

**Calibration** (`b`, then `2`): play a click track, then `-`/`=` until the flash lands on
the click. The view also shows the spectrogram with the beat band marked, the onset
curve with the detected beats, the level against the silence threshold, and every
tempo's score. Details in the agent README.

Frames (~86 a second) go into a ref rather than React state, and each view draws from it
in one `requestAnimationFrame` loop (`useCanvasLoop`), per "Hardware Constraints" below.

Anywhere but the kiosk the panel just shows "bpm agent unreachable".

## Hardware Constraints

This page runs on a Surface Laptop 3 (displaytop, see `pi/docs/services/display-kiosk.md`)
with 8 GB of RAM and two screens, each running its own browser. That's plenty, but it's
an always-on kiosk on a solar battery, so panels should stay cheap. Any panel that
animates many elements should follow the pattern established
in `MallardPanel.tsx`: draw on a single `<canvas>` with one `requestAnimationFrame`
loop (capped at 24 fps) rather than many independently CSS-animated DOM nodes, pre-render
repeated images once to an offscreen canvas instead of redrawing them every frame, and keep
a safety cap on how many elements render. The mallard panel draws about a thousand ducks
this way without trouble.

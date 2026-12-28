# The Opium Den app

opiumden.live as an iPhone and Android app: live rooms, past sets, artists, and the DJ booth. It uses the
same backend and data as the site, so an account, a chat or a set is the same thing on both. What it needs to
go in the stores is in `RELEASE.md`.

Expo SDK 58, TypeScript, expo-router. The app's name is one constant, `APP_NAME` in `app.config.ts`; its id, `live.opiumden.app`,
can't change once it's published.

## What's in it

Five tabs, each with its own stack, and a mini player above them. Sets, artist pages and rooms open in whichever tab you're in.

| Tab | What's there |
|---|---|
| Home | Who's on air, or a replay when nobody is, and the latest sets |
| Live | The room on air, or a list to pick from. Off air, being told when someone's on |
| Archive | Every past set, by artist |
| Artists | Everyone who plays, and their pages |
| You | Name and dancer, notifications, blocked people, account, DJ booth, about |

Paths are the site's (`/set?id=3`, `/dj?name=tyler`, `/room?room=live`), so the site's path builders work here and
links to opiumden.live open the same page in the app (`app/+native-intent.ts`). `/alerts` and `/admin` stay on the web.
Open pages with `go()` (`src/lib/go.ts`), which puts the tab's first page behind them.

## Who can do what

Nothing asks for a login until someone does something that needs one (`askForProfile`), and then it carries on
with what they were doing.

| No account | A profile | A DJ account |
|---|---|---|
| Listen, rewind, watch a room, read its chat | Chat | The booth: setup, stream password, going live |
| Past sets and their replays | Your own picture instead of a dancer | Sending a live alert |
| Notifications, following a DJ | Same name and look on every phone | Editing, trimming and deleting sets |
| A name and dancer on this phone | | Artist page |
| Reporting and blocking | | |

- The backend only plays a live stream to someone with a name and a look, so a guest gets a made-up one ("guest 4821")
  and a free dancer the first time they listen.
- Chat needing a profile is the app's rule. The site's chat doesn't, on the same rooms.
- A DJ account is added to a profile from You, and Tyler approves it like one from the site. The two share a password,
  and either login works on both. Accounts: `pi/docs/api.md#den-app`.
- Tyler's DJ admin (approving, reports, everyone's sets) is only on the web.

## Code

```
app/              routes only, each one line to its screen
  (tabs)/         the tabs. (home,live,archive,artists,you) has the pages all five share
src/player/       the audio engine, mini and full player
src/session/      who you are: a guest or a profile
src/features/     a folder per part: home, room, sets, artists, account, booth, notifications, moderation
src/api/          the client, queries, and calls the site doesn't have (/den)
src/ui/           buttons, text, waveform, segment text, poppy, dancers
src/theme/        colours, type, spacing
src/test/         stand-ins for the phone and the backend
```

- **Shared with the site.** `@/` is `website/`. The app imports its React-free files as they are: the API types and calls (`djApi.ts`),
  and the rules for replays, stages, waveforms and set-up text. A changed one shows up in this app's
  type check. Hooks and components are the app's own. A shared file can't import React or use the browser when it's loaded.
  The list is whatever `grep -rhoE '"@/[^"]+"' app src | sort -u` says; `.github/workflows/mobile-checks.yml` runs the app's checks
  when one of those folders changes.
- **State.** Backend data is in react-query (`src/api/queries.ts`). The rest is a few small stores (`src/lib/store.ts`): player, session,
  presence, push, blocks. Logins and room keys are in the phone's keychain, preferences in AsyncStorage.
- **Pages behind the one you're on** stay mounted, in every tab. Anything that ticks or animates has to stop there, or they all redraw at
  once while something plays: `usePlayerInFront` for the position, `useNow` for clocks, `useIsFocused` for animations.
- **Dancers.** The app has twelve of its own (`src/ui/dancers/`), drawn in code. Numbers 0 to 11 are the same slots as the site's
  characters, so someone has a character on both, a different one.
- **Icons and splash** are drawn from the poppy: `node scripts/make-icons.mjs`.

### Player

`src/player/engine.ts` has the rules and no native code; `nativePlayer.ts` is expo-audio behind it, so tests run the engine alone.

- One track at a time, playing on in the background with lock screen controls. The live stream can't be seeked from there.
- Live can be rewound to anywhere in the set and brought back. Paused, it hangs up after 30 s so it doesn't hold one of the
  backend's 25 places.
- After a drop it reconnects with a growing wait, from where it was. In the background phones hold timers back, so there it
  reconnects straight away.
- It remembers where you were in each set, and a replay rolls into the next one. There's a sleep timer.

### Rooms

`RoomKeeper` checks you in every 15 s while the room's on screen or you're listening. In the background it stops, and the backend
keeps you in for as long as the stream's playing. A profile uses its account's `owner_key` in the rooms, a guest one made up on
the phone.

### Notifications

Push only, no account or email. The phone's Expo token goes to `PUT /den/push` with which DJs it wants, again on each start and
login since tokens change. They're sent when someone sends a live alert (`pi/docs/services/dj-stream.md#live-alerts`), and to a DJ
when they're approved. They don't work on an emulator, or before `RELEASE.md`'s set-up.

### Reporting and blocking

Tap someone in a room, or their message. A report goes to Tyler. A block stays on the phone and hides their messages, their dancer and their
stays in replays, by `author_id`. The house rules and privacy pages are the site's text (`denPolicies.ts`).

## Running it

It has native modules, so it needs its own build rather than Expo Go.

It needs `google-services.json` in `mobile/` (`RELEASE.md`).

```bash
npm install                            # in website/ too: the shared files use its types
npx expo prebuild --platform android   # makes android/, not in git. again after changing app.config.ts
npm run android                        # builds, installs and starts it. npm run ios on a mac
npm start                              # after that, just the js
```

**On Windows** `npm run android` fails: React Native's C++ build goes past the 260 character path limit from this folder. `npm run build:android`
(add `-- release` for one that runs without the dev server) copies the app to `C:\od-build`, builds there and prints where the apk is; install it
with `adb install -r`. Set `OPIUM_DEN_BUILD_DIR` for somewhere else, as short.

It talks to the real backend unless `EXPO_PUBLIC_API_BASE` says otherwise. For a local one (`pi/services/website-backend`, port 8000) on an emulator:

```bash
adb reverse tcp:8000 tcp:8000
EXPO_PUBLIC_API_BASE=http://localhost:8000 npm start
```

Plain http only works in a debug build.

## Checks

`npm run check` is types, lint and tests. `src/test/screens.test.tsx` opens every page through the router with a pretend backend; the engine,
session, presence, push and blocks have their own tests next to them.

# Opium Den

## Overview

The opium den is the music section. Its front page and library are on
tyler-schwenk.com; the live section is its own site, opiumden.live (`DEN_SITE.md`):

- `/opium-den`: the den itself. What the project is, links over to the live section and the
  library, and a list of outside radio and sets worth listening to.
- `/opium-den/library`: our own music library, behind a login. See
  `website/docs/MUSIC_LIBRARY.md`.
- **The live section**, everything DJ, on `opiumden.live`:
  - `opiumden.live`: the section's front page. A live monitor for each DJ on air (the
    way into their room, with the live alerts signup), and the archive of
    every past set.
  - `opiumden.live/room?room=<room>`: a live room, a live stream's full view. The
    stream, how long it's been on, who's listening, and a chat. Several DJs can be on at
    once, each in their own room (`room` is their mount: `live` for Tyler, their handle for
    anyone else). Without `?room=` it's the only room on air, or a list to pick from.
  - `opiumden.live/set?id=<set id>`: a past set's full view, with its waveform and its
    chat replaying as it plays.
  - `opiumden.live/alerts`: signing up for an email when we go live (any artist), and where
    those emails' unsubscribe links land.
  - `opiumden.live/dj?name=<handle>`: a DJ's page: their photo, bio, links and sets.
  - `opiumden.live/booth`: the DJ booth, where DJs log in (Tyler with the admin login).
    `?join` opens it on making an account, and `/guide` is the setup guide.
  - `opiumden.live/artists`: everyone who plays here, and the way in for DJs.
  - `opiumden.live/about`: what the station is, with the house rules (`/rules`) and privacy notes
    (`/privacy`) off it (`DEN_SITE.md`).
  - `opiumden.live/admin`: Tyler's DJ admin (sets, alerts, DJs, chat, room
    pictures), on the admin login. The live section's top bar links to it only while the
    browser's signed in as the admin. See `website/docs/ADMIN.md#dj-admin`.
- **The phone app** (`mobile/docs/APP.md`): the live section as an app, on the same backend. It imports
  this section's React-free files as they are (the API types, replay rotation, set-up text and so on), so
  changing one changes both. Search `mobile/` for `@/` to see which.
- The old addresses (`/opium-den/live/*`, `/opium-den/set`, `/guest-dj`) forward to opiumden.live.

`app/opium-den/layout.tsx` wraps the two on the main site: the home button and the den's look
(`.den-page`). `den/app/layout.tsx` does the same for opiumden.live, with its own menu (`DenMenu`). The player's in each site's
root layout (see Player below). The pages are server components for their metadata; the live monitor, set list, room
and set replay are the client parts.

## Look

A seismograph's chart paper: warm off-white paper, black ink, faint grid lines, and one
signal red for anything you can play and anything live. Sets are drawn as their waveforms,
mirrored about the middle like a seismograph trace.

- Colours are Tailwind theme tokens in `globals.css` (`@theme`): `den-bg` (the paper),
  `den-raised` (panels on it: the monitor, the chat), `den-ink` (text, rules, waveforms),
  `den-muted`, `den-faint`, `den-line` (grid lines and the hairlines between rows),
  `den-accent` (signal red, for fills) and `den-accent-soft` (a darker red for text, so it
  reads on the paper). Use them as `bg-den-bg`, `text-den-muted`, `border-den-line`, etc.
- Type: Inter Tight (`font-den`, extra bold and tightly tracked for the big headings) and
  JetBrains Mono (`font-den-mono`, small and usually uppercase, for times, counts, labels,
  chat names and status lines). Both are loaded in `app/layout.tsx`.
- Panels are square with a 1px ink border; full-width ink rules sit under headings and
  above footers. `.den-grid` is the chart paper (grid lines every 25px down and 40px
  across), behind the live monitor and the set page's waveform.
- Red shows up as: the round play buttons, played waveform bars and playheads, the
  blinking on air dot (`.den-rec-blink`), the playing set's title, the red edge on the
  room's header and the den's live panel while on air, underlines on mono links, and the
  full stop after the big headings.
- `.den-invert` flips the tokens to light ink on black. The player bar uses it, so its
  controls take the same classes as everywhere else.
- `.den-page` (on the layout's wrapper) sets the font and paints `html`/`body` the paper
  colour, so the space the player bar pads onto the body and iOS overscroll don't flash
  white. `.den-font` is just the font, for the player bar, which also shows on the rest of
  the site.
- **Covers** (`SetArt`): each set can have a cover image, uploaded from the DJ admin page. It
  shows square and cropped to fill, in full colour: in the set list, the player bar, the live monitor and room (the set being recorded), the set
  page, and the phone's lock screen. Without one it's a grey tile with a faint record on
  it.
- The intro's "what is this" is a `<details>` disclosure styled as a mono link.
- **Listen**: outside links come from `LISTEN_LINKS` in `page.tsx` (name, source, url),
  shown as rows with an arrow. Stacked name over source on phones, side by side from
  `sm` up. Only `http` urls open in a new tab, so a `#` placeholder stays put.

### The live section's look

Everything on `opiumden.live` is an 80s hi-fi's fluorescent display instead: lit shapes on
black glass, nothing physical. `den/app/layout.tsx` puts `.den-hifi` (`globals.css`)
around it, which flips the den's tokens to green on black with orange-red for anything playing or
live, so the same classes work. While you're there the player bar matches. The rest is in
`components/opium-den/hifi.module.css`:

- **Type**: three looks only. Michroma (`--font-den-wide`) for titles, buttons and labels:
  `.heading`, `.label`, every h1 to h3, and any `font-den-mono` in caps (except the tiniest, 10px).
  The about page's text is in it too. VT323 for the small running text (descriptions, chat, times, forms), always at 16px or up.
  `SegmentText` for the big readouts.
- `SegmentText`: slanted 14 segment digits and letters, unlit segments faintly showing, for the
  time on air, the stats and "off air". Letters, digits and `- : .` only.
- `DisplayHero`: the front page's title under a poppy (`DenLogo`, also on the about page). The
  poppy (`PoppyMeter`) is drawn in code: its veins light up from the middle like a level meter
  while something plays, for show (nothing measures the sound), and wires run down its stem and
  off both sides of the screen.
- `DisplaySection`: a section with its name set into a bracket line, and room for a link.
- `.tag`: the slanted outlines that stand in for buttons, filled on hover or when selected
  (`.tagRed` for playing). `.field` is a text box.
- `.amber`: recolours a section amber. The archive and the replay use it.
- `.den-pen`: the tuner's glowing orange needle, at "now" on a live trace and wherever playback is
  on a set's waveform (the list, thinner with `.den-pen-thin`, and the set page) or a rewound live
  trace. `.den-needle` is the thin one as a seek slider's knob (`SliderBar`'s `needle`) and on the phone player bar's progress line.
- `.den-wave` cuts waveforms into segments.

## The den

`/opium-den`: the intro, then **Live from the den** (`LiveSectionLink`), one panel linking
to the live section (in a new tab) with "my dj sets, live and recorded, with their chat" and the live
status line. It gets a red edge while the stream's on (status polled every 15 s while the
tab's visible). Then the link to the library (`LibraryLink`) and the Listen links.

## Live Section

`opiumden.live`. When Tyler's practicing on the decks, whatever's playing streams live,
and every session is recorded and shows up here as a past set once it ends. The pipeline
(rekordbox, butt, icecast, recording) is in `pi/docs/services/dj-stream.md`.

**DJs**: the public pages call them artists; the booth, the admin and the code say DJ. The den is where it's live from, and everyone who plays is a DJ, Tyler included,
and several can be on at once, each in their own live room (DJs below). Whoever's on (`dj` on the status and the set, `DjGuest` in
`djApi.ts`) is named wherever they show, and where there's room the name links to their page
(`DjLink`). Only sets from before Tyler had a DJ profile can have no DJ, and those show no
name:

- the status line (`LiveStatus`): "Live now · Tracepoint on the decks · on air for ...",
  or with several on, "Live now · 2 rooms live: Tracepoint, Tyler · 4 listening"
- the live monitor's readout: "artist Tracepoint", linked
- set rows and the set page's header line, first and linked: "Tracepoint · Nov 18, ..."
  (not on a DJ's own page, where every set is theirs)
- the player: "Tracepoint live now" under the stream, "Tracepoint · date" under a set
- their photo stands in for the cover (`djSetThumbUrl`, `djLiveThumbUrl`) on their sets
  and their live stream until one's uploaded; it isn't zoomable like a real cover
- their bio shows under "about this set" on their sets' pages, after the description,
  with their name in front

A set can have **several DJs** (a b2b off one pair of decks): its own `dj`, plus `co_djs`
added from the booth. Everywhere above names them all, its own DJ first (`djByline`:
"Tyler b2b Tracepoint"; `DjLinks` where each name links), shows each one's bio, and stands
in with its own DJ's photo. It's on every one of their pages, where it's named even
though the other sets there aren't.

`/artists` (`ArtistsPage`) lists every approved DJ who's on, Tyler too, with their photo and bio (if
they've written one), each linking to their page. Next to its heading, the booth's way in: "Log in / Sign up", or
"Your booth" when the browser's logged in as a DJ or the admin.

- **Header**: `DisplayHero`, "Live from the den" under the poppy. The menu sits top right
  (`DEN_SITE.md`).
- **Live monitors** (`LiveHero`, one per DJ on air, stacked, from `status.streams`; the
  replay below when nobody is): each the way into its room.
  A header reads out the stream in mono: "On air" with a blinking dot, when it started,
  how long it's been going (ticking every second, `useNow`), and how many are listening
  (only once someone is), with the set's cover once one's uploaded. Then a red **Listen**
  button and **Enter the room**, which goes to that stream's room (`liveRoomPath`). Only people in the
  room can listen (Live Room below). With a name and look saved in this browser, Listen
  plays right there and that's you in the room; without one, it takes you to the room's
  way in, and coming in starts it. Under that, chart paper (`LiveTrace`) with the set so far traced
  from the left edge to the pen, which is "now": its sound, measured by the Pi as it
  streams (`GET /dj/live/trace?room=`, polled every 10 s), drawn with the same mirrored bars as a
  finished set (`WaveBars`) and as far across as the levels cover. A tick along the top
  marks each chat message, and the latest three are pinned on where they were said, each
  in its own lane (one on phones). The room's chat is polled every 15 s. Both are only
  fetched while live. Without a trace yet (the first seconds of a set, or a Pi that hasn't
  got the endpoint) it's just the baseline. A time axis runs under it: the start, halfway,
  and "now".
- **The replay** (`ReplayHero`, `replayRotation.ts`): when nobody's on, the monitor has a
  past set already partway through, so there's always something on. The public sets play back
  to back around the clock like a radio station, reshuffled each time through them all. It's
  worked out from the time alone (`replayAt`), with nothing on the backend, so everyone gets
  the same set at the same moment. It's amber and says "Replay, not live" with the DJ, the
  recording date and the title (linking to the set's page), and "On air" up top stays unlit.
  **Listen** joins it where it's up to; the waveform is a seek bar, and while that set's
  playing the monitor follows the player instead of the clock. When a set ends the next
  one comes on by itself, on whatever page you're on (`play`'s `followWith`, `replayAfter`):
  whatever the clock's on, or if you skipped ahead and the clock's still on that set, the one
  after it from the top. Playing anything else ends that; a set played from the archive just
  stops at its end. Under it, a link down to the archive and a big **Get notified when we go live** button (`AlertSignup
  prominent`) that opens the live alerts signup in place. Until the first answer it says
  "tuning in...". "Off air" (`LiveHero` with no stream) only shows when the backend can't be
  reached or there are no sets.
- **Live alerts link**: while live, a small "Get an email when we go live" under the monitor
  opens the signup in place (see Live Alerts below). Off air the replay has the big one
  instead.
- **Archive** (`SetList`, `SetTrace`): under the heading, once more than one DJ has a set,
  a row of tags to filter by DJ (`DjFilter`): "All" and each DJ who's played one, most sets
  first, each with its count (a set with several DJs counts for each). Sets with no DJ only show under All. Picking one narrows the
  list to theirs; the waveforms keep the whole list's scale, so rows don't
  jump. It's just this page view's state, not in the url (a DJ's own page is the link to
  send). A DJ whose last set goes drops it back to All. Then the sets, newest first. Each row is the set's cover,
  the title (or "untitled set"), the date and how many chat messages, and the start of the
  description (with "more" when it's long enough to be cut off). Beside it on desktop (under
  it on phones), the set's waveform drawn to scale: the longest set runs 88% of the row
  (78% on phones) and the rest are cut to match, with its length just past the end, and a
  tick above it for each chat message. So one very long set can't squash the rest, 1:30 is
  never short of halfway (`traceScale.ts`): when the longest set's over 3 hours, lengths up to 1:30
  are to scale over the first half, and 1:30 to the longest over the second. That's for
  where a set ends; inside a waveform, time always runs evenly. A ruler on the same scale
  runs along the top on desktop, marked every half hour, or on a squeezed second half
  every hour from 3:00.
  The cover plays or pauses it: a play icon over it on hover (always on touchscreens),
  bouncing bars while it plays, pause on hover then. The trace is a seek bar too (the
  same `RangeOverlay` as the set page): click or drag to play from there, hover to see the
  time you'd land on. The playing set's title goes red, and its trace turns red up to a
  playhead with the time under it. The title opens the set's page.
- Each set's waveform and chat are loaded once (`useDjSetTraces`), not with every poll:
  chats all at once, waveforms one at a time, newest first, so the Pi never works out
  several at once. Until a waveform's in, its trace is flat faint bars, pulsing while it
  loads; a failed one stays flat (logged to the console).
- Status and sets are polled every 15 s while the tab is visible (`useDjStream`), so the
  page flips to live on its own and a finished set appears shortly after it ends.
- If the backend can't be reached, the monitor stays on off air with the error in its
  header, and the archive doesn't show.

Covers, titles and descriptions are set, and sets trimmed or deleted, from the DJ admin page
(`website/docs/ADMIN.md`). A set's cover can go on while it's still recording, from the
tab's "On air now" card.

On the home page there are two ways in (object fields in `website/docs/HOME.md`):

- **The cave** itself (the red and black arch the backdrop paints) goes to the den: an
  invisible hotspot the size of its mouth, outlined on hover. While the stream's live, music
  notes float up out of it (`djNotes`).
- **The radio tower** up on the crest of the hill just left of the cave, clear of the house
  roof, goes to the live section. It's idle
  (`radio-tower-idle.png`, steady red light) off air, and broadcasting
  (`radio-tower-live.png`, signal waves) with a blinking LIVE! tag while live
  (`liveIconSrc`, `liveTag`). Both sprites were cut from one sheet
  (`input/opium-den/Pixel Art Radio Towers_ Idle and Active.png`, gitignored) with the same
  canvas and base point, so the swap doesn't shift it.

Getting around: the den links to the live section and back. The room and set pages go back
to the section ("Live from the den", "Archive"), and the section's live monitor goes into the
room ("Enter the room" while live, "The room" off air).

## Live Room

`opiumden.live/room?room=<room>`, laid out like a stream page: a live stream's full view.
It's a link of its own, so it can be sent around when someone goes live, and it's where
the live alert emails point (the sender's room).

- **Which room** (`pickRoom` in `LiveRoom`): `?room=`, or without it, the only room on air.
  With several on and none picked, the page is "Live rooms" and a list to pick from
  (`LiveRoomList`: each room's cover, DJ and status line, the whole row a link). With
  nobody on and none picked, it's the off-air paper with the alerts signup. Inside a
  room, any other rooms on air are listed under "Also live", above the stage. Everything
  below is per room: its stream, stage, people and chat (`useRoomPoll` fetches per room and
  never shows one room's answer in another).

- **Layout**: built around the people in it and the chat. The room is exactly one screen tall (less the player
  bar when a past set's playing, via the `--den-bar-clearance` variable `PlayerBar` sets on
  the body), so the page itself never scrolls and the message box sits at the bottom where
  a thumb is. On top, a compact header: the set's cover, "Live room", the status
  line (not when the big "off air" is under it), the time on air in segment digits (not on phones), the red play button, "Go live" while you're listening from earlier on, and volume
  on desktop. Under it while live, the stage (below), then the chat panel filling the rest; off air it's just the chat. "Live from the den" at the top goes back to the section,
  and while the stream's loaded a **Minimize** button next to it shrinks the room back to the player bar.
- **Coming in** (`RoomEntry`): while live, you pick a name and a look before you're in,
  and you can't listen until you are: the Pi only plays the stream for someone in the
  room. Until there's a name and a look, "Who's coming in?" takes the place of the stage
  and chat, and the header has no play button. Coming in starts the stream, straight from
  the tap, as the name and look just picked. Off air there's nothing to pick, since the
  room's closed.
  - The name is the chat's (remembered in this browser, below), so coming back skips it.
  - **Who you'll be**: a grid of the twelve characters (below). The ones someone else in
    the room already is are greyed out and say "taken", kept up to date every 5 s from
    `GET /dj/room` while you choose. The picked one dances; the rest are still frames.
    You have to pick one (or a picture) to come in, and one someone else takes while
    you're choosing comes unpicked. The last tile, "your own", uploads a picture on
    the spot (`POST /dj/room/photos`); it then shows as a "your pic" tile, picked. The
    look is remembered in this browser too (`useRoomLook`, `localStorage` key
    `den-room-look`: `{"avatar": n}` or `{"photoId": n}`).
  - "change" under the chat's message box brings it back (with cancel and Save) to change
    either. If the Pi turns you away (your name or character got taken, or your picture
    was removed) it comes back with the reason and what you had, to edit.
- **Stage** (`LiveRoomStage` in `LiveTrace`, `RoomPeople`), only while live: the set's
  loudness trace so far on chart paper, the same as the monitor's, raised up a little to
  leave the room's people the floor along the bottom (they can stand over its bottom edge),
  with the chat ticks along the top but no pinned messages. The same people show up again
  on the set's page when it's played back (Set Page below).
  - **Going back** (`TraceSeek` in `LiveTrace`): the set so far is a seek bar. Click or
    drag to play from there (it starts the stream if it wasn't playing); hover shows how
    far behind live you'd land. While you're behind, the trace is red up to a red playhead
    and the header has "Go live". Near the pen is live. The people and chat stay live
    either way: it's only the music that's behind.
  - **People** (`RoomAvatar`, `roomCharacters.ts`): each one is a little dancing kid from
    the disco flier (`public/video/disco/dancers/`, `DANCERS` in
    `components/disco/constants.ts`), the looping webp, or its still png under reduced
    motion. Characters go in the order Snoopy, Sally, Linus, Schroeder, Shermy, Head back
    (the girl with her head thrown back); the next six are the same ones dark (inverted,
    `invert(1) hue-rotate(180deg)`), so twelve in all (`ROOM_CHARACTER_COUNT`, which the
    Pi's `DJ_ROOM_CHARACTER_COUNT` has to match). The number comes from the Pi: the one
    picked, or the lowest one free, so a small room is all different characters. Past
    twelve the list starts over. Someone who uploaded a picture stands in as it instead,
    in a round frame. They stand evenly spread, no more than 15% apart, so a small
    room stands together in the middle. Everyone's name is over their head in small mono
    caps, yours in red.
  - **Bubbles** (`useLiveBubbles`): whatever someone says pops up in a speech bubble over their name for 30 s
    (`BUBBLE_LIFETIME_MS`), as well as in the chat. The 30 s counts from when this page
    first saw the message, not its timestamp, so a phone with its clock off still gets
    them (messages already there on the first load count from when they were sent, so they
    don't all pop at once). A bubble that would run into its left neighbour's goes up a
    lane on a stem, and newer bubbles draw over older ones. Bubbles near the stage's edges
    hang to the inside. The layer doesn't take clicks.
  - **Coming and going** (`useDjRoom`, run by `DenPlayerProvider` so it outlives the
    page): you're in one room at a time: the room open on screen during its set, or else
    the room whose stream you're listening to from anywhere on the site (the track's
    `liveRoom`), so minimizing the room or browsing elsewhere keeps you on its stage. Going
    to another room leaves the first. While you're in it checks in with the Pi (`POST /dj/room`)
    with your name, look and the chat's browser key every 15 s while the tab's visible, and
    straight away when it's shown again, and gets everyone back.
  - **The stream brings you in** (`djLiveTrack`, `useListenerId`): its url carries its room, your
    listener id (the sha256 of the chat's browser key, worked out as the site loads, the
    same as the Pi's, so the key itself never goes in a url) and your name and look. The
    Pi checks you in from those as it starts and keeps you in for as long as the audio
    flows, which is what covers a locked phone or a backgrounded tab, where the page can't
    check in. So play anywhere (the section, the bar, the lock screen) starts straight from
    the tap and puts you in the room, a new set or a Pi restart included. If your
    character's been taken it gives you a free one; if your name's someone else's this set
    it won't play, and the site takes you to the room's way in to pick another.
  - Stopping being in (closing the room without listening, pausing or closing the player
    elsewhere, closing the page) sends a leave (`POST /dj/room/leave`, `keepalive`);
    otherwise the Pi drops anyone it hasn't heard from either way in 40 s. A room
    empties when its set ends. Every stay is saved on the Pi for the set's replay. Backend
    side: `pi/docs/api.md#dj-stream`.
- **Chat** (`LiveChat`): each room's own. Anyone can read it: the room's last few hours of
  messages, so its last set's chat stays up for a while. It follows new messages unless you've scrolled up to
  read, and scrolling it doesn't drag the page. Sending only works while the stream's live;
  off air the message box is swapped for the live alerts signup, the header says it opens
  with the next set, and an empty room points to the archive.
  - Under the message box it says "chatting as <name> · change". "change" goes back to
    the way in (above) to change your name or look; so does sending as a name that turns
    out to be someone else's. The room owns the chat and the name (`useDjChat`,
    `useChatNickname`) and hands them to `LiveChat`, since the stage shows the same messages.
  - The name is remembered in this browser (`localStorage`, key `den-chat-nickname`,
    falling back to just this page load when storage is blocked). Names are small mono
    caps: your own in ink, everyone else's in red.
  - One person per name per set: the first browser to send with a name during a set holds
    it until the set ends, and nobody else can chat as it meanwhile (ignoring case). The
    next set, every name's free again, so a new device just takes its name back then. Each
    browser makes a random key once (`localStorage`, key `den-chat-key`) and sends it with
    every message, and the room's check-ins. Coming into the room while live claims the
    name too, so it's yours before you've said anything. Sending as a name someone else
    has this set says so and opens the name panel, the message still waiting in the box. Backend side:
    `pi/docs/api.md#dj-stream`.
  - Messages are one line, up to 280 characters; names up to 24. Inputs are 16px on phones,
    since iOS zooms the page into anything smaller. Sending too fast (more than 8 a minute)
    gets a "slow down" note instead of the message.
  - The room is re-fetched every 3 s while the tab's visible (`useDjChat`), whole, so a
    message deleted from the DJ admin page disappears for everyone. Your own message
    shows the moment it's sent.
- Status is polled every 5 s in here (faster than the section), so the listener count and
  going off air show quickly.
- While the live stream is what's loaded, the player bar steps aside in here
  (`useCoverPlayerBar`), since the header has the controls. Anything else playing (a past
  set) keeps the bar.

The backend side (`/dj/chat`, limits, moderation) is in
`pi/docs/api.md#dj-stream`.

## DJs

How someone becomes a DJ, and what's on the server side, is in
`pi/docs/services/dj-stream.md#djs`.

Anyone can make an account; Tyler approves it. Setting up to stream happens after that, as
a checklist in their booth, and the parts that don't need approval can be done while they
wait.

The pages:

- **The setup guide** (`opiumden.live/booth/guide`): a static page walking a new DJ
  through Tailscale, getting their master into butt (Windows with rekordbox, Mac with
  BlackHole, other software), butt's settings, checking it works, what they can do while on,
  and troubleshooting. It's generic: their own stream password and Tailscale invite are in
  their booth, which it points to. The server address and port come from `DJ_STREAM_SERVER`
  in `djApi.ts`. The instructions are `DjSetupSteps.tsx`, shared with the booth's checklist.
  Its steps carry `#step-n` ids to link to.
- **The booth** (`opiumden.live/booth`, `GuestBooth`), the one link to send a DJ.
  Signed in as the admin (the `/admin` login, `adminToken`), it's Tyler's own booth: his
  DJ profile is the admin account's, so there's no second login. It's the same booth as
  everyone's, with a "DJ admin" link, no password form (his is the admin's), no Setup tab,
  and "Your stream" saying he streams to `/live` (`is_admin_dj`). The admin login wins if
  both are stored. Every page of it is headed "DJ booth." under links back to the live
  section and to the guide.

  Logged out, it's the way in (`GuestEntry`): a line on what it is, then "Log in", with
  "New here? Make an account" under it (and "Got an account? Log in" back). Which one's showing
  is in the url (`?join` is making an account, `BOOTH_JOIN_PATH`), so a refresh, the back button or a shared link keeps it. If a
  login ran out while the booth was open (a `401` from any request), it lands back here
  saying so. A reset email's link (`?reset=<token>`, `BOOTH_RESET_PARAM`) opens "Set a new
  password." in place of the tabs, logged in or not (`ResetPasswordPanel`): the new one
  twice, then it logs them straight in and takes the token off the url. An expired or used
  link says so, with the way back to log in to ask for another.
  - **Log in**: handle and password (JWT from `POST /dj/guests/login`, through
    `requestLoginToken` in `lib/useAdminAuth.ts`, kept under `djGuestToken`). The handle's
    taken as typed less any `@` in front, any case. The password has a show/hide toggle
    (`PasswordInput`) and a "Forgot your password?" that opens asking for a reset link under
    the form (`ResetLinkRequest`): their handle or email, then "check your email", the same
    whether or not anyone matched. A wrong handle or password shows the backend's
    message and "Make an account as <handle>", which opens making an account with that handle. A waiting account logs in like any other.
  - **Make an account** (`GuestJoinForm`): DJ name, handle, email, password and an optional
    note for Tyler. The handle follows the name (lowercased, dashes for anything else) until
    they type their own, with the page address it makes shown under it. Its shape is
    checked as they type; the other fields once they've left them, and everything when they
    send, which jumps to the first wrong field. The button's never greyed out for a wrong
    field: it says what's wrong instead. A taken handle (`409`) comes back as the handle's
    error. It answers with their login, so they land straight in their booth.

  Logged in, it's their booth. Under the heading, who they are: photo (or their initial),
  name, `@handle`, a blinking "On air" while their set's live, and links to their page, the
  DJ admin (Tyler) and Log out. **While they're waiting on Tyler** a banner says so, there are
  only Setup, Your page and Account, nothing of theirs is public (the links to their page are
  hidden), and their photo loads with its `photo_key` (`djOwnPhotoUrl`). Then the tabs
  (`?tab=` in the url, the first tab without one): Setup comes first until they've a set of
  their own, and sits before Account after that. Until then the booth also reloads their
  profile and sets every 10 s, so being approved, butt connecting and the set landing show up
  on their own. All of them stay mounted while hidden, so an unsaved edit on one
  survives flipping to another. The cards are the DJ admin page's, in the den's look
  (`UiLookProvider value="den"`, see `website/docs/ADMIN.md`):
  - **Setup** (`GuestSetup`, not Tyler's): the checklist, each item opening to its own
    instructions. What's done, locked and next is worked out in `djSetup.ts`.

    | Item | Opens | Ticked |
    |---|---|---|
    | Fill in your page (optional) | right away | by the booth: a photo or a bio |
    | Install Tailscale | right away | by hand, or butt connecting |
    | Get your sound into butt | right away | by hand, or having played |
    | Accept the Tailscale invite | once approved | by hand, or butt connecting |
    | Put your settings in butt | once approved | by the booth: butt connected |
    | Play your first set | once butt's connected | by the booth: on air, or a set of their own |

    Hand ticks are kept on their account (`PUT /dj/guests/me/setup`), so they carry between
    phone and laptop. Butt having connected is `first_connected_at`, and having played counts
    as connected. The settings (`GuestButtSettings`) each have a copy button that says
    "Copied" for a moment: address, port, their mount, their stream password (dotted out with
    its own Show) and user. "New stream password" asks in place first, since butt stops
    connecting until the new one's pasted in.
  - **Go live**: whether they're on air (with a link to their own room), others are (they
    can go on too, in a room of their own), or nobody is; while they're on air the "On air now" card for the live set's cover and who else is playing
    (in someone else's set they've been added to, it says so and has "Take me off"); live
    alerts (`GuestAlertsPanel`: how many it'll go to, and the form, usable only while
    they're on air, once per set, which the backend enforces), shown once they've played.
  - **Your sets** (with how many): the DJ admin page's set cards (see
    `website/docs/ADMIN.md#dj-admin`). The list comes from `GET /dj/sets` with their login,
    so it has their private sets too; a private set's audio and cover add its `access_key`
    as `?key=` (`djSetAudioUrl`, `djSetImageUrl`), since an `<audio>` or `<img>` can't send
    a login. Private sets never reach the public pages: the live
    section and their page don't get them.
    A set someone else added them to is here too, counted, as a smaller card
    (`JoinedSetCard`): who played it, a player and "Take me off".
  - **Your page** (`GuestProfileCard`), everything on it public: the photo, a round tile
    you tap (or drop an image on) to change (`CoverPicker`), which saves as soon as it's
    picked, with Remove beside it, then DJ name, a bit about them (with a counter near the limit) and
    up to six links, saved together. A link with no name is named after its site
    (`soundcloud.com`); one with a name but no address is caught before saving. While
    there's something unsaved it says so, with Discard, and the browser asks before a
    reload or close loses it.
  - **Account** (`GuestAccountCard`): the handle they log in with, their email (only Tyler
    sees it, saved on its own), changing their login password (the current one, then the
    new one twice, each with show/hide, and what's wrong said when they try), and Log out.
    Forgot the current one? "Email me a reset link" sends one to their saved email (or says
    to add one first). Tyler can still reset it by hand from the DJ admin page.

  Every request runs inside an `AdminFetchContext` holding the DJ's token (or the admin's),
  so it carries their login and the backend decides what they can touch
  (`pi/docs/api.md#dj-stream`). Kept out of search engines. The player bar stays on, like
  the rest of the den.
- **A DJ's page** (`opiumden.live/dj?name=<handle>`, `DjProfile`): their photo, name,
  bio and links, then their sets, the ones they were added to too, as the live section's to-scale list ("Sets", under three stats: how many sets, hours and
  chat messages, the last shown once every set's chat has loaded; without the
  DJ's name on each unless several played it), playing through the shared player. It reads the handle on the client
  and polls once a minute, so new DJs and sets need no rebuild.

## Live Alerts

People can sign up for an email when we go live ("Get an email when we go live"), or turn on
notifications in the phone app; an alert goes to both. Alerts
are never automatic: Tyler writes and sends each one from the DJ admin page, or a
DJ from their booth while they're on (DJs below). The
backend, the emails and the mail setup are in `pi/docs/services/dj-stream.md#live-alerts`.

- **Signup** (`AlertSignup`): an email box and "Sign up", with a line saying it's only
  when we're live and every email can unsubscribe, and under them "email me when": any artist
  goes live (the default) or only one of them, from the DJ list, with the DJ in context
  (`djId`, whoever's on air) first. There's no confirmation email: once it's in, it turns
  into "You're on the list", with a red line saying to mark the first one not spam if it
  lands there. It starts as a small bell and mono link with a red underline that opens it
  (under the section's live monitor while live), as a big tag with a bell (`prominent`:
  the live monitor off air), or open (`startOpen`: the live room off air, the alerts page,
  and while live under the room chat's "Get notified", a bell in the chat's header that
  opens and closes it).
- **`opiumden.live/alerts`** (`AlertsLanding`): one static page that reads its query on
  the client. `?unsubscribe=<token>` unsubscribes ("You're off the list", with the signup
  link in case they change their mind). It runs as the page opens, as a POST, not from
  the link itself, so mail scanners that open links can't trigger it. A bad link says so
  and offers the signup. With no query it's just the signup, so it's the link to send
  people.
- Errors are the backend's own sentences (a bad address, too many tries, mail not set up).

## Set Page

`opiumden.live/set?id=<set id>` (`SetReplay`), one past set replayed with its chat, like
a SoundCloud track page: the set's full view. One static page that reads `?id=` on the
client, so new sets need no rebuild. Laid out like the live room: one screen tall, less the
player bar when it's showing.

- **Header**: the cover, the title (or date), "date · length · N messages" in mono, the red play
  button, and an "about this set" toggle when it has a description. Once this set's loaded
  in the player, back 15 s and forward 30 s sit either side of play, and volume next to
  them on desktop, and a cast button when there's somewhere to send it. "Archive" at the
  top goes back to the section, and while this set's loaded a **Minimize** button next to
  it shrinks the page back to the player bar.
- **Where it starts**: `?t=1:23:45` (also `23:45`, or plain seconds; `momentLinks.ts`)
  opens the page ready to play from there: the waveform's playhead and the chat replay sit
  at that moment, a note says "starts at 1:23:45, from the link", and play starts there.
  Browsers won't play audio before a tap, so it waits for play. Without `?t=`, a set
  you've played before picks up where you left off ("picks up at 1:02:13 · start over").
- **Copy link** ("copy link at 12:34", `CopyMomentLink`): copies the set's link with `?t=`
  at wherever it's got to (where it'll start, before it's playing), or the plain link
  under a second in.
- **Cover**: when the set has one, tapping it opens it full screen (`CoverViewer`) over
  everything. A tap anywhere, the close button or Escape closes it.
- **Waveform** (`Waveform`): the set's loudness as bars (from `GET /dj/sets/{id}/waveform`),
  mirrored about the middle on chart paper (`WaveBars`, shared with the live section's
  to-scale list). It's the seek bar: played bars are red, and on desktop the stretch up to the mouse is faint red with the time you'd land
  on. Click or drag anywhere to play from there, even when the set isn't loaded yet
  (`play(track, startAtS)` holds the position until the file's metadata is in). Elapsed and
  total time sit in its bottom corners. An invisible range input lies over it
  (`RangeOverlay`, shared with `SliderBar`), so keyboards and screen readers seek it too. On a
  touchscreen a tap jumps there and a sideways drag scrubs, but scrolling the page from on top of
  one does nothing (`useSliderTouch`). Every slider and waveform works this way.
  It's as many bars as fit the width (3px each), each the loudest of its slice. While it
  loads it's flat faint pulsing bars, and if it fails they stop pulsing, it says so and
  still seeks.
- **Chat markers**: under the waveform, a tick for every message at its moment, red once
  passed. Tap one to jump there.
- **The room as it was** (`RoomPeople`, `peopleAt`, `replayBubbles`): under the waveform,
  on the same chart paper, the live room's people stand as they were at that point in
  the set, the same characters (or pictures) and name tags as live, each with a bubble for whatever
  they said in the 30 s of the set before where playback is. People come and go as the
  set plays, and seeking jumps straight to who was there then. Bubbles can spill up over
  the waveform without getting in the way of seeking. Who was there comes from
  `GET /dj/sets/{id}/people` (`useDjSetReplay`), each stay placed on the set's timeline like
  its chat. Sets from before stays were saved get everyone who chatted instead, each from
  their first message to the end of the set, in the order they first spoke. Before
  playing it's whoever was there at the very start.
- **Chat replay**: only the messages up to where playback is, so the chat fills in as the
  set plays and empties back out when you skip back, like being there. It follows the newest
  line unless you've scrolled up (`useStickToBottom`, shared with the live room). Each line
  starts with its time in the set, which jumps there. The header counts "6 of 9". Before
  playing it says when the first message comes in. Your own name shows in ink, like in
  the room.
- Messages are matched to a set by time, and placed a few seconds earlier than they were
  sent, since listeners hear the stream behind the decks. How that works is in
  `pi/docs/api.md` (`GET /dj/sets/{set_id}/chat`).
- The set, its chat and its waveform are loaded once (`useDjSetReplay`), no polling. The
  waveform loads on its own since an older set's first one can take the Pi a few seconds.
- A bad or missing id, or a deleted set, shows a note pointing back to the section.
- While this set's the one loaded, the player bar steps aside (`useCoverPlayerBar`). With
  a different set or the stream playing, the bar stays.

## Player

Every set and the stream on opiumden.live play through one player for that whole site (the main site has its own, for the library), in two forms: the
**full view** (a set's page, or the live room for the stream) and the **minimized** bar
along the bottom of every other page.

- **One player for everything** (`useAudioPlayer`, provided by `DenPlayerProvider` in the
  root layout, and read with `useDenPlayer`): a single audio element, so
  playing a set stops the stream and vice versa. It isn't in the page and the root layout
  never unmounts, so it keeps going as you move around the whole site (all internal links
  are `next/link`, so nothing reloads the page), with the tab in the background, or the
  phone locked. A full page reload stops it, and so does crossing between tyler-schwenk.com and
  opiumden.live, which each have their own.
- **Songs play as a queue** (`playQueue`): the music library hands over a list and it moves on
  by itself when one ends, from inside the `ended` event, or a locked phone wouldn't let the
  next one start. The bar gets next and previous buttons, and the lock screen gets them in
  place of skip back/forward. Previous goes to the start of the song once it's over 3 s in.
  Playing a set or the stream clears the queue. Songs don't keep their place.
- **Picking up where you left off** (`setPositions.ts`): a playing set's place is saved
  in localStorage (`den-set-positions`) every 10 s and wherever it's paused or seeked to.
  Playing it again from anywhere (the list, its page, a DJ's page) starts there, unless it's
  started at a particular spot. A place under 30 s in, or within 30 s of the end (finished),
  isn't kept, and only the 50 most recent sets are.
- **Reconnecting**: losing the connection mid-play gets it back on its own. That's an
  error, the stream cutting off, or waiting on data for 10 s (`STALL_TIMEOUT_MS`), which is
  what a phone hopping between wifi and cellular usually does. It retries after 1, 2, 4, 8
  and 15 s (`RECONNECT_DELAYS_MS`), or straight away when the browser says it's back
  online. It picks up where it was: a set's time, a rewound stream's place, or the live edge
  for live. Meanwhile the notice line (`PlayerNotice`) says it's reconnecting. If none of
  the retries work, it stops and says to check the connection. A failure before anything
  played (the Pi's down, the stream's full) isn't retried; it says so straight away.
- **Keyboard** (`usePlayerShortcuts`), on `/opium-den` pages while something's loaded:
  space or k plays and pauses, left and right skip back 15 s and forward 30 s, m mutes. It
  leaves keys alone when you're typing, a control has focus (a focused slider's arrows,
  a focused button's space), or a dialog's open. Other pages keep their own keys (the
  gallery's arrows, the console).
- **AirPlay and Cast** (`castTarget.ts`, `CastButton`): in Safari it's AirPlay, to an Apple
  TV or an AirPlay speaker. Elsewhere it's the Remote Playback API,
  which is Chromecast from Chrome on Android. The button only shows once the browser has
  seen somewhere to send it: in the player bar, and in the live room's and set page's
  headers while that's what's loaded. It opens the browser's own list. A Chromecast
  fetches the stream's url itself, so it's still you listening in the room.
- **Live, or from earlier on**: the live stream can play from any point in the set so
  far. The Pi serves the set's recording from there and keeps reading it as it grows
  (`GET /dj/live?at_s=`), so you stay that far behind until you go back to live
  ("rewound" in `useAudioPlayer`). Its clock is seconds since the stream's `started_at`, the
  same as the trace's. A seek within a few seconds of what live sounds like (`LIVE_SNAP_S`,
  counting the relay's ~8 s lag, `LIVE_LISTENER_LAG_S`) just plays live. Pausing the live
  stream hangs up instead of buffering; playing it again picks up where you paused if you
  were behind, or at the live edge if you weren't. When the set ends, a rewound stream
  plays to the end of the recording and stops.
- **Tracks** (`PlayerTrack`, built by `djSetTrack` and `djLiveTrack` in `djApi.ts`) carry
  their full view's link (`href`) and cover thumbnail (`artSrc`) along with the title and
  audio url. A live room's stream is always the one track id (`djLiveTrackId(room)`),
  whatever set's on, and carries its room (`liveRoom`, null for a set) and when it started
  (`liveStartedMs`), the clock its seeking counts from.
- **Lock screen**: it sets the media session, so phones show the title, the cover (the
  site's icon without one), play/pause, skip back/forward and a scrubber (position state).
  The stream gets play/pause and skip back/forward, but no scrubber.
- **Player bar** (`PlayerBar`): pinned to the bottom of every page once anything plays, a
  black strip (`.den-invert`) wherever on the site it shows. Cover, title, red play/pause, back 15 s / forward 30 s, a seek bar with elapsed and total
  time, cast (when there's somewhere to send it), volume, and an X. For the live stream (`LiveProgress`) the seek bar runs from the
  set's start to now, full while it's live. On the left is how long it's been on, or while
  you're behind, how far (-2:15). On the right is a blinking LIVE, or while you're behind a
  "Go live" button (`GoLiveButton`). Skipping back from live goes 15 s back from what you
  were hearing. The cover and
  title open the full view. On phones it folds down to a mini player (cover, title,
  play/pause, cast, the X, a thin progress line) and tapping anywhere but the buttons opens the
  full view. The X is for when you're done listening (`stop`): it stops and unloads the
  audio, clears the track and takes the controls off the lock screen, and the bar's gone
  until something's played again. While
  it's up it pads the page's bottom so nothing hides under it. Dragging a seek bar only
  seeks when you let go (`useScrub`), so a drag is one range request to the Pi instead of
  dozens.
- **When the bar hides**: on the full view of whatever's loaded (the page calls
  `useCoverPlayerBar` with its track id, and the bar steps aside while they match), and on
  pages with no room for it (`/display`, the kiosk screens, and `/admin`, which has its
  own bottom nav on phones). The audio keeps playing either way.
- **Minimizing**: a full view's Minimize button (`MinimizeButton`, via
  `useMinimizePlayer`) goes back to the page you were on, scroll and all, so the bar comes
  back over it. If the full view was the first page you landed on there's nothing to go
  back to, so it goes to the live section instead.

## Playlist Tracker

A local tool, not a page on the site, for checking the rekordbox USB against Spotify. The
music library gets playlists itself (`pi/docs/services/music-library.md`), so use that to add
music. `python website/scripts/check_playlists.py` compares
Tyler's Spotify playlists with the rekordbox USB and the laptop, and rewrites
`tracker.csv`: a row per song with its playlist, position, artist, title, status, the
files it matched and the playlist's link. It only reads the USB (`--usb E:/` if it isn't
on D:).

Add `--download` to also get every `missing` song, into `downloaded/<playlist_name>/`, before
the tracker is written. Songs on the USB or laptop are skipped, `check version` ones too. A
song that fails stays `missing` and is tried again next run.

Its files are in `input/opium-den/playlists/`, gitignored because the repo is public:

- `playlists.json`: `playlist_ids` (the id in each Spotify link) and `laptop_folders`
  (searched for mp3s, relative to this folder or absolute). Add a playlist here.
- `tracker.csv`: the results. Rewritten each run, so don't edit it by hand.
- `downloaded/`: the songs on the laptop, a folder per playlist.
- `.venv/`: python environment with spotDL, which `--download` runs. Setup is in the
  `README.md` there.

Song lists come from Spotify's public embed pages, so playlists have to be public and only
the first 100 songs are checked (it prints a warning at 100). USB songs come from
`PIONEER/rekordbox/export.pdb`. Songs match on artist and title, ignoring accents, case and
plurals. The status is `on usb`, `laptop only` or `missing`, with `, check version` when the
title matches but the mix or edit doesn't.

## Files

| File | Purpose |
|------|---------|
| `website/scripts/check_playlists.py` | The playlist tracker (see above) |
| `website/app/layout.tsx` | The main site's root layout; mounts `DenPlayerProvider` around the whole site |
| `website/den/app/layout.tsx` | opiumden.live's root layout: its own `DenPlayerProvider`, the menu, `.den-hifi` |
| `website/den/app/about/page.tsx` | The about page |
| `website/components/opium-den/DenMenu.tsx` | opiumden.live's hamburger menu |
| `website/app/opium-den/layout.tsx` | The frame for every den page: home button, `.den-page` |
| `website/app/opium-den/page.tsx` | The den, its metadata, and the Listen links (`LISTEN_LINKS`) |
| `website/den/app/page.tsx` | The live section's page and metadata |
| `website/den/app/room/page.tsx` | The live room's page and metadata |
| `website/den/app/set/page.tsx` | The set page and its metadata |
| `website/den/app/alerts/page.tsx` | The live alerts page and its metadata |
| `website/den/app/dj/page.tsx` | A DJ's page and its metadata |
| `website/den/app/booth/page.tsx` | The DJ booth's page |
| `website/components/opium-den/MovedPage.tsx` | The forward for an old address: replaces the url with the new one, keeping the query and hash |
| `website/den/app/booth/guide/page.tsx` | The DJ setup guide (all static) |
| `website/den/app/admin/page.tsx` | The DJ admin's page (kept out of search engines) |
| `website/components/opium-den/DjAdmin.tsx` | The DJ admin: the admin login, then the DJ cards (`DjSetsTab`), all in the den's look |
| `website/components/opium-den/DjAdminLink.tsx` | The live section's "DJ admin" link, shown only to a browser signed in as the admin |
| `website/app/opium-den/live/[[...page]]/page.tsx`, `opium-den/set/page.tsx`, `guest-dj/page.tsx` | Forward the old addresses to opiumden.live |
| `website/components/opium-den/DenPlayerProvider.tsx` | The site's shared player (`useDenPlayer`), the player bar, `useCoverPlayerBar` and `useMinimizePlayer` for full views, and your place in the live room (`useDenRoom`, `listenLive`, `useOpenRoom`) |
| `website/components/opium-den/LiveSectionLink.tsx` | The den's link over to the live section, with the live status |
| `website/components/opium-den/DjBooth.tsx` | The live section: wires the live monitor and set list to the shared player |
| `website/components/opium-den/LiveHero.tsx` | A live monitor on the section (one per DJ on air), the way into their room: the on air readout, buttons and time axis |
| `website/components/opium-den/ReplayHero.tsx` | The monitor while nobody's live: a past set partway through, marked as a replay |
| `website/components/opium-den/replayRotation.ts` | Which set is on while nobody's live, and how far in, from the time |
| `website/components/opium-den/DisplayHero.tsx` | The live section's logo and indicators |
| `website/components/opium-den/PoppyMeter.tsx`, `poppyShape.ts` | The logo's poppy and wires, and their shape (shared with the app) |
| `website/components/opium-den/DisplaySection.tsx` | One section of the display, named in a bracket line |
| `website/components/opium-den/SegmentText.tsx`, `segments.ts` | Text on a 14 segment display, and the segments and letters (shared with the app) |
| `website/components/opium-den/hifi.module.css` | The live section's display styles |
| `website/components/opium-den/LiveTrace.tsx` | The monitor's chart paper: the set so far traced with the room's chat, the latest messages pinned on; and the live room's stage (`LiveRoomStage`), whose trace is a seek bar (`TraceSeek`) |
| `website/components/opium-den/RoomEntry.tsx` | The live room's way in: name, character picker, picture upload |
| `website/components/opium-den/RoomAvatar.tsx` | How someone looks in the room: their character or their picture |
| `website/components/opium-den/roomCharacters.ts` | The room's twelve characters, and which one an avatar number is |
| `website/components/opium-den/useRoomLook.ts` | Remembers the character or picture you picked, in this browser |
| `website/app/admin/RoomPhotosPanel.tsx` | The DJ admin page's list of uploaded room pictures, with Remove |
| `website/components/opium-den/RoomPeople.tsx` | The live room's people, live and replayed: characters, name tags, chat bubbles |
| `website/components/opium-den/roomStage.ts` | Where people stand, their bubbles, and who was in at a point in a set (shared with the app) |
| `website/components/opium-den/LiveStatus.tsx` | The "Live now / Off air" line for one stream or several, shared by the den's link, the room and the room list |
| `website/components/opium-den/LiveRoom.tsx` | A live room: which room, header, stage and chat |
| `website/components/opium-den/LiveRoomList.tsx` | Live rooms to go into: the picker when several are on, and "Also live" |
| `website/components/opium-den/useRoomPoll.ts` | Polls something per live room (chat, trace, who's in), never mixing rooms |
| `website/components/opium-den/LiveChat.tsx` | The room's chat panel: messages, message box, name change |
| `website/components/opium-den/SetList.tsx` | Every past set, to scale, with the half-hour ruler |
| `website/components/opium-den/traceScale.ts` | The set list's scale: how wide a length is drawn, and the ruler's marks (tested in `traceScale.test.ts`) |
| `website/components/opium-den/SetTrace.tsx` | One set's waveform drawn to scale in the list, with its chat ticks; a seek bar |
| `website/components/opium-den/SetArt.tsx` | A set's cover, or the placeholder tile |
| `website/components/opium-den/CoverViewer.tsx` | A cover full screen, from the set page |
| `website/components/opium-den/SetReplay.tsx` | The set page: header, where it starts (`?t=` or where you left off), copy link, waveform, chat replay |
| `website/components/opium-den/Waveform.tsx` | The set page's waveform seek bar with chat markers, plus the shared bars (`WaveBars`) |
| `website/components/opium-den/wavePeaks.ts` | Squeezing a waveform into fewer bars, and the flat ones while it loads (shared with the app) |
| `website/components/opium-den/ChatLine.tsx` | One chat line, shared by the room and the replay |
| `website/components/opium-den/useDjSetTraces.ts` | Loads each listed set's waveform and chat once, for the to-scale list |
| `website/lib/useNow.ts` | The current time, ticking, for the monitor's elapsed clock |
| `website/components/opium-den/useDjSetReplay.ts` | Loads a set, its chat, who was in the room and its waveform for the set page |
| `website/lib/useStickToBottom.ts` | Keeps a chat list on its newest line unless you've scrolled up |
| `website/components/opium-den/MinimizeButton.tsx` | A full view's Minimize button, back to the page you were on with the bar |
| `website/components/opium-den/PlayerBar.tsx` | The minimized player along the bottom (mini player on phones) |
| `website/components/opium-den/PlayerControls.tsx` | Play/pause, skip, progress and volume, shared by the bar, the room and the set page |
| `website/components/opium-den/SliderBar.tsx` | Seek and volume slider, and `RangeOverlay` (the invisible range input the slider and waveform sit under) |
| `website/components/opium-den/EqBars.tsx` | The bouncing equalizer (`.den-eq-bar` in `globals.css`) |
| `website/components/opium-den/playerIcons.tsx` | Play, pause, skip, volume, chevron, send, external link, record and spinner icons |
| `website/components/opium-den/useAudioPlayer.ts` | The audio element: play/pause/seek/volume state, playing the live stream from earlier on, reconnecting, resuming sets, cast targets, media session |
| `website/components/opium-den/setPositions.ts` | Where each set was left off, in localStorage (tested in `setPositions.test.ts`) |
| `website/components/opium-den/momentLinks.ts` | `?t=` links to a moment in a set: reading, writing and building them (tested in `momentLinks.test.ts`) |
| `website/components/opium-den/castTarget.ts` | AirPlay (Safari) and Remote Playback (Chromecast): watching for targets and opening the picker |
| `website/components/opium-den/usePlayerShortcuts.ts` | The player's keyboard shortcuts on den pages |
| `website/lib/useScrub.ts` | Holds a slider's drag position and commits it on release |
| `website/lib/usePoll.ts` | Fetch now and every so often while the tab's visible; used by the hooks below and the room's status |
| `website/components/opium-den/useDjStream.ts` | Polls `/dj/status` and `/dj/sets` for the live section |
| `website/components/opium-den/useDjChat.ts` | Polls a room's `/dj/chat`, sends messages, remembers the nickname and the browser's key |
| `website/components/opium-den/useDjRoom.ts` | Keeps you in a live room (check-ins to `/dj/room`) while you're in, and gets who's in it |
| `website/components/opium-den/useListenerId.ts` | This browser's listener id for the live stream's url (the sha256 of its chat key) |
| `website/components/opium-den/AlertSignup.tsx` | The live alerts signup: a link that opens an email box |
| `website/components/opium-den/AlertsLanding.tsx` | The alerts page: unsubscribes from an email's link, or the signup |
| `website/components/opium-den/DjLink.tsx` | A DJ's name linking to their page, for bylines |
| `website/components/opium-den/DjLinks.tsx` | Everyone on a set or stream, each name linked, "b2b" between |
| `website/components/opium-den/DjProfile.tsx` | A DJ's page: header, links and their sets |
| `website/den/app/artists/page.tsx`, `website/components/opium-den/ArtistsPage.tsx` | The artists page: everyone's bio and the way in for DJs |
| `website/components/opium-den/GuestEntry.tsx` | The booth logged out: log in or make an account tabs (in the url) |
| `website/components/opium-den/GuestJoinForm.tsx`, `handles.ts` | Making an account, which logs them in, and what makes a good handle (shared with the app) |
| `website/components/opium-den/GuestSetup.tsx` | The booth's "Setup": the checklist |
| `website/components/opium-den/djSetup.ts` | What's on the setup checklist, done, locked and next (tested in `djSetup.test.ts`) |
| `website/components/opium-den/DjSetupSteps.tsx`, `djSetupText.ts` | The setup instructions the checklist and the guide share, and their words (shared with the app) |
| `website/components/opium-den/DenForm.tsx` | Den-styled form pieces for the booth: `DEN_INPUT_CLASS`, `DenField` (with its error, `fieldErrorProps`), `PasswordInput`, `CharCount`, `DenButton`, and the tab bar (`DenTabs`, `tabPanelProps`) |
| `website/components/opium-den/GuestBooth.tsx` | The booth: the way in or their booth, the header and who's logged in, the waiting banner, and the tabs |
| `website/components/opium-den/GuestButtSettings.tsx` | The checklist's butt server settings, and renewing the stream password |
| `website/components/opium-den/GuestProfileCard.tsx`, `djPageDraft.ts` | The booth's "Your page": photo, name, bio, links, and tidying and checking the edits (shared with the app, tested in `djPageDraft.test.ts`) |
| `website/components/opium-den/GuestAccountCard.tsx` | The booth's "Account": handle, email, login password (with emailing a reset link), log out |
| `website/components/opium-den/GuestPasswordReset.tsx` | Asking for a password reset link (`ResetLinkRequest`) and setting a new password from one (`ResetPasswordPanel`, `NewPasswordForm`) |
| `website/components/opium-den/MemberPasswordReset.tsx` | The same for an app account, on `/reset` |
| `website/components/opium-den/PolicyPage.tsx`, `denPolicies.ts` | The house rules and privacy pages, and their text (shared with the app) |
| `website/app/admin/ReportsPanel.tsx` | The DJ admin page's reports and banned list |
| `website/components/opium-den/CoverPicker.tsx` | An image you tap or drop onto to replace: set covers and DJ photos |
| `website/app/admin/DjGuestsPanel.tsx` | The DJ admin page's DJs: approve or turn down requests, on or off, password reset, a note while the shared invite isn't set |
| `website/app/opium-den/djApi.ts` | Types, fetchers, urls and limits for the `/dj` endpoints (chat, covers, live alerts, DJs), the live section's paths, and sets and the stream as player tracks (`djSetTrack`, `djLiveTrack`), shared with the admin tab |

Times and lengths are formatted with `parseBackendTime`, `formatDate`, `formatDuration`
and `formatElapsed` from `website/app/admin/format.ts`.

`set_id` and `image_id` are optional in `djApi.ts`'s types and checked with `== null`: the
site deploys on push but the Pi is pulled by hand, so for a while the site can be talking
to a backend from before covers existed, and it should just show the placeholder then.

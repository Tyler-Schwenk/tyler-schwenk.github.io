# DJ Stream

Whatever's playing out of rekordbox on the DJ laptop streams live to the Opium Den's live
section (`opiumden.live`), and every session gets recorded and listed
there as a past set. Streaming starts by itself when there's sound and stops after a stretch of
silence, so practicing is all it takes to go live. The den is where it's live from, and
everyone who plays is a DJ there, Tyler included: anyone else makes an account on the site,
Tyler approves them, and they get their own stream and page (see DJs below).
Several DJs can be on air at once, each in their own live room (see Live rooms below).

## How it fits together

```
rekordbox (DDJ-400 master, also sent to the laptop's own output by PC MASTER OUT)
  -> butt on the laptop: captures that output, mp3 320 kbps, auto start/stop on signal
  -> icecast on fart-pi (dj-stream-icecast, host port 8010, LAN + tailnet only)
     tyler sends to /live (his password, in icecast's config), each dj to their own
     mount (icecast asks the backend whether their password's right); up to 4 at once
  -> website backend (website-backend-api), for each mount that's live (its live room):
       - polls icecast's status every 3 s -> GET /dj/status (every live room, whose it is)
       - ffmpeg copies the stream to /mnt/ssd/dj-sets/<start time>_<room>.mp3
       - a second ffmpeg (the meter) measures its loudness -> GET /dj/live/trace?room=
       - relays the stream to listeners, bringing each into its live room -> GET /dj/live?room=&listener=&name=&avatar= (through the existing tunnel)
       - or plays it from earlier on in the set, out of the recording as it grows -> GET /dj/live?...&at_s=
       - serves finished sets -> GET /dj/sets, GET /dj/sets/{id}/audio
       - works out each finished set's waveform (ffmpeg) -> GET /dj/sets/{id}/waveform
       - keeps the room's chat, replayed per set -> GET /dj/sets/{id}/chat
       - keeps who was in the room, replayed per set -> GET /dj/sets/{id}/people
       - keeps each set's cover image -> PUT/GET /dj/sets/{id}/image
       - keeps the live alerts list, and emails it (and pushes to phones with the app) when the admin (or a dj) sends one -> /dj/alerts
       - djs: sign-ups, approval, logins, profiles, photos, stream passwords -> /dj/guests
  -> the live section (opiumden.live): past sets, and a way into each live room
     (opiumden.live/room?room=<room>), which has the stream, a character for everyone in the
     room (POST /dj/room) and a chat (GET/POST /dj/chat). each past set has its own page (opiumden.live/set?id=)
     with its waveform and its chat replaying, each dj their own (opiumden.live/dj?name=),
     and djs have their booth (opiumden.live/booth)
  -> the phone app (mobile/docs/APP.md): all of that too, over the same endpoints
```

Icecast never goes through the Cloudflare tunnel. Listeners only ever reach the backend's
`/dj/live` relay on `api.tyler-schwenk.com`, so icecast's source port and admin pages stay
private and the tunnel config doesn't change.

Cloudflare's CDN terms restrict serving "a disproportionate percentage of... audio files"
without a paid product, and whether tunnel traffic counts is unsettled. At this scale (a
handful of listeners, occasional sessions) that's an accepted risk. If it ever becomes a
problem, the fallback is moving icecast to a small VPS and having the laptop send there.

## Files

| File | Purpose |
|---|---|
| `pi/services/dj-stream/docker-compose.yml` | The icecast container, on the backend's docker network |
| `pi/services/dj-stream/Dockerfile` | Debian's `icecast2` package, run as the `icecast2` user |
| `pi/services/dj-stream/icecast.xml.template` | Icecast config: up to 4 sources at once, `/live` with Tyler's password, every other mount checked with the backend; passwords filled in at start |
| `pi/services/dj-stream/entrypoint.sh` | Checks the passwords are hex, writes the config to `/tmp`, starts icecast |
| `pi/services/dj-stream/.env` | `ICECAST_SOURCE_PASSWORD`, `ICECAST_ADMIN_PASSWORD` (not in git) |
| `pi/services/website-backend/app/dj_stream.py` | The watcher: a `LiveStream` per live mount, each with its recording, meter, room and listener count |
| `pi/services/website-backend/app/routers/dj.py` | The `/dj` endpoints (see `pi/docs/api.md#dj-stream`) |
| `pi/services/website-backend/app/dj_waveform.py` | Works out and caches each set's waveform with ffmpeg |
| `pi/services/website-backend/app/dj_trim.py` | Cuts a set's mp3 down when its DJ trims it |
| `pi/services/website-backend/app/dj_rewind.py` | Listening from earlier on in a live set: reads the recording from a point and follows it as it grows |
| `pi/services/website-backend/app/dj_live_meter.py` | The live meter: the set's loudness while it's on, for the live trace |
| `pi/services/website-backend/app/routers/dj_chat.py` | Each live room's chat, `/dj/chat` (open only while that room's live, admin can delete) |
| `pi/services/website-backend/app/routers/dj_room.py` | Who's in each live room, `/dj/room` (check-ins and leaving, saved as visits; uploaded pictures under `DJ_SETS_DIR/room-photos`) |
| `pi/services/website-backend/app/dj_room.py` | A live room's people, in memory: timeouts, names, characters and pictures |
| `pi/services/website-backend/app/routers/dj_alerts.py` | Live alerts, `/dj/alerts`: signup, unsubscribe, and the admin's list and send |
| `pi/services/website-backend/app/den_push.py`, `routers/den_push.py` | Push notifications to phones with the app, and which ones each phone wants |
| `pi/services/website-backend/app/den_members.py`, `routers/den_members.py` | The app's accounts, `/den`, and keeping them the same as a DJ's |
| `pi/services/website-backend/app/routers/dj_moderation.py`, `moderation.py`, `word_filter.py` | Reports, bans and blocked words |
| `pi/services/website-backend/app/dj_alert_email.py` | What an alert email looks like, html and plain text |
| `pi/services/website-backend/app/mailer.py` | Sends email over SMTP, one message per recipient |
| `pi/services/website-backend/app/routers/dj_guests.py` | DJs, `/dj/guests`: sign-ups, approval, login, profile, links, photo, public pages, icecast's stream password check |
| `pi/services/website-backend/app/dj_guest_email.py` | The DJ emails: a new request or a report (to Tyler), approved, and password reset links (to them) |
| `pi/services/website-backend/app/dj_password_reset.py` | Password reset links, DJs' and app accounts': signed, one hour, spent once the password changes |
| `pi/services/website-backend/scripts/create_dj_guest.py` | Makes a DJ by hand, resets its password, sets its stream password, turns it off or on |
| `website/components/opium-den/GuestBooth.tsx` | The DJ booth (`opiumden.live/booth`): login, setup checklist, on air or not, alerts, profile, their sets |
| `website/components/opium-den/GuestEntry.tsx` | The DJ page before login: log in or make an account |
| `website/den/app/booth/guide` | The setup guide DJs follow |
| `website/components/opium-den/DjProfile.tsx` | A DJ's public page (`opiumden.live/dj?name=`) |
| `website/app/admin/DjGuestsPanel.tsx` | Approving requests and managing DJs, on the DJ admin page |

## Recording

- The watcher starts ffmpeg (`-c copy`, no re-encode) the first poll a mount is live, and
  adds a `dj_sets` row with no `ended_at` and the mount's room. Each live mount has its own
  recorder, so two DJs on at once make two sets side by side.
- When butt disconnects, icecast ends the stream, ffmpeg exits, and the row gets
  `ended_at`, `duration_s` and `size_bytes`. If icecast says it's off air while ffmpeg is
  still going, the watcher stops ffmpeg itself.
- Anything under 120 s (`MIN_SET_DURATION_S`) is deleted, row and file. That catches
  butt's auto start tripping on a bump.
- If the backend restarts mid-set, the file just ends there. On startup, unfinished rows
  get finished using the file's last-modified time.
- If butt drops and reconnects (Wi-Fi blip), that's two sets.
- Sets are public as soon as they end. Give them a title and description, or delete them,
  from the DJ admin page. A DJ can make any of their own sets private from
  their booth (DJs below).
- Covers: the DJ admin page can give a set a cover image, while it's still recording ("On air
  now") or any time after. They're kept in `/mnt/ssd/dj-sets/images/set_<id>/` with a
  thumbnail, and go when the set does (deleted, or thrown away for being too short).
- Trimming: a set's DJ (from their booth) or the DJ admin page can cut its start and end
  off after it's finished, listening while they drag the handles in. It's for good: the
  mp3 is cut (no re-encode) and the set's start and end times move in with it, so its chat
  and the people in its room still line up and anything from the cut parts is gone from the
  replay. The file keeps its name, so the start time in it is when recording started. It
  can't go under 120 s; delete it instead. Details: `pi/docs/api.md#dj-stream`.
- An mp3 at 320 kbps is about 145 MB an hour, on the SSD at `/mnt/ssd/dj-sets`.
- Once a set's kept, the watcher works out its waveform in the background (ffmpeg decodes
  it to low-rate mono and measures each slice's loudness, a few seconds for a long set)
  and saves it next to the mp3 as `<start time>_<room>.waveform.json`. If that fails, or the set
  is older than this, it's done on the first request for it instead.
- While a set's on, a second ffmpeg, the live meter, listens to icecast too and prints the
  stream's loudness every second, measured the same way as the waveform (same filter,
  same parsing in `dj_waveform.py`), so the live trace and the finished set look alike.
  The levels are kept in memory for that set and served at `GET /dj/live/trace`, squeezed
  to at most 600 bars, for the live section's monitor. It's its own ffmpeg, not part of the
  recorder, so if it fails the recording carries on; the watcher starts it again (at most
  every 30 s, `METER_RETRY_S`), and each level is placed by its stream time plus when that
  ffmpeg started, so a restart leaves a gap instead of shifting what came after. When the
  set ends the levels are dropped: the recording's own waveform takes over.
- The live rooms' chat is never thrown away. A set's chat is whatever was sent in its room
  while it was on air, matched by room and time, so the set page can replay it (see
  `pi/docs/api.md#dj-stream`).

Listeners hear the stream roughly 5-15 s behind the decks (butt's buffer, icecast's
burst, the browser's buffer).

Listeners can also go back in a live set and play it from earlier on (`?at_s=` on
`/dj/live`). That reads the recording being written above, from the byte that matches
the moment (the file's size over how long it's been recording, so any bitrate works), and
keeps reading as ffmpeg adds to it, so they stay that far behind until they go back to
live. Each one is a file read off the SSD, sent a little faster than real time, so it
costs the Pi about what a live listener or a past set does, and counts toward the same
cap. The relay caps listeners at 25 (`MAX_LIVE_LISTENERS`),
every room together, since they all share the Pi's upload.

## Live rooms

Every mount on air gets its own live room, named for the mount without the slash: Tyler's
is `live`, Tommy's `tracepoint`. A room is its stream, its recording and live trace, its
listeners, the people on its stage and its chat, all separate from any other room. On the
site:

- **The live section** (`opiumden.live`) shows a monitor for each DJ on air (one off-air
  monitor when nobody is), each with its own listen button and way into its room.
- **A room's page** is `opiumden.live/room?room=<room>`. Without `?room=` it's the only
  room on air, a list to pick from when several are, or off air. Inside a room, any others
  live are listed under "Also live".
- **Listening** to one room's stream puts you in that room. Someone's in one room at a time
  on the site: the room on screen, or else the one they're listening to.
- **Names** are held per room per set, so the same name can be in two rooms at once.
- **Alerts** link to the sender's own room. A DJ's alert is about their own set.
- **Limits**: icecast takes 4 sources (`<sources>` in `icecast.xml.template`). Each one
  uses 2 of icecast's 40 clients (the recorder and the meter); the relay's 25 listeners
  are the rest. A fifth DJ's butt gets "too many sources connected" and keeps retrying.
  Each room costs the Pi one more recording and one more meter ffmpeg (both light: the
  recorder copies, the meter decodes to low-rate mono). Raising `<sources>` means
  checking `<clients>` still covers 2 per source plus 25.

## DJs

Every set has a DJ, and the site says who: their name on the stream, the set list, the set
page and the player, their photo where a set has no cover, and their own page
(`opiumden.live/dj?name=<handle>`) with their bio, links and every set they've played.
Friends stream from their own laptop and place; Tommy (Tracepoint) was the first.

### Tyler's own DJ profile

Tyler is a DJ like everyone else, with a booth and a page, but on his admin login:

- **It's linked to the admin account** (`dj_guests.user_id`, added by the `m0007`
  migration). The admin login opens his booth at `opiumden.live/booth`, the same booth
  everyone gets: name, bio, photo, links, his sets (private too), the live set's cover and
  alert, plus a link to the DJ admin. No separate DJ login or password card.
- **He streams to `/live`**, as before, with icecast's own password from
  `dj-stream/.env`. The watcher credits whatever's on `/live` to his profile. His profile has
  no stream password, so his handle (`tyler`) isn't a mount anyone can stream to, and his
  booth's "Your stream" says there's nothing to set up.
- **It's not in the DJ admin's list** of DJs to approve or turn off.
- **Making it** (once, on the Pi; it also credits every set with no DJ to him, which is
  all his sets from before, and running it again just credits any new ones):

```bash
docker exec -it website-backend-api python scripts/create_dj_guest.py --admin --username tyler --name Tyler
```

  Until it's made, `/live` sets have no DJ, and the admin login's booth says to run it.

### How someone becomes one

1. **They make an account.** There's one link to send a DJ: `opiumden.live/booth`, also
   linked from the live section's DJs bit. It's log in or make an account (`?join` opens on
   making one; a login that doesn't work offers making one with that handle). It takes a DJ
   name, a handle (their login, their page's address and their stream's mount), email,
   password and a note. It's a `dj_guests` row that's off and waiting. If
   `DJ_GUEST_REQUEST_EMAIL` is set in the backend's `.env`, Tyler gets an email about it.
   They're logged straight in, but until they're approved the login only opens their own
   profile and setup ticks: no invite, no stream password, nothing public, and their photo
   only loads with a key their booth has.
   Someone with an account in the app asks from its You tab instead (DJ name, handle, note),
   and it's the same request. Either way it's one login: their handle or email and one password
   work in the app and at the booth.
2. **Tyler approves.** DJ admin page (`opiumden.live/admin`), DJs: Approve. They're on, their
   stream password is made, and they get an email with their booth, the setup guide and the
   Tailscale invite. In the app they get a
   notification too, if they've them on. Turning one down deletes the DJ account, and its login
   stops working (an app account stays, without it).
3. **The Tailscale invite is the same for everyone**: one reusable fart-pi share link, set
   once as `DJ_GUEST_TAILSCALE_INVITE_URL` in the backend's `.env` (Tailscale admin console,
   Machines, fart-pi, Share, copy a reusable invite link; then `docker compose up -d`). It's
   shown in every DJ's booth and approval email. While it's unset their booth says it's
   coming and the admin's DJs card says to set it. Unused invite links expire after
   30 days and a reusable one takes up to 1,000 accepts; make a new one and swap it in when
   it stops working. Port 8010 is open to everyone fart-pi's shared with (the
   `autogroup:shared` rule, `pi/docs/services/tailscale.md#acls`), so there's no per-DJ ACL.
4. **They work through their booth's Setup tab**: install Tailscale, accept the invite, get
   their master into butt, and copy butt's settings (address, port, their mount and stream
   password). Only the invite and the settings need approval. It ticks the settings itself
   once icecast lets their butt in (`first_connected_at`), since that proves Tailscale and the
   settings work; what it can't see they tick by hand (`setup_done`). Both columns came with
   the `m0010` migration. The guide (`opiumden.live/booth/guide`) has the same
   instructions plus fixes. It's Tyler's laptop setup below in other words, with Mac steps too.
5. **They play something.** Their booth flips to "You're on air", the live section says
   they're on the decks, and once they stop for a minute the set's on their page.

Nothing about a DJ touches `dj-stream/.env` or needs a container rebuilt.

### How it works

- **Getting in**: icecast's port 8010 is LAN and tailnet only, so a DJ reaches it over
  Tailscale, through the fart-pi share. Icecast still never goes through the tunnel.
- **Their own mount**: each DJ streams to their own mount, their handle (`/tracepoint`),
  with their own stream password (random hex, in `dj_guests.stream_password`). Icecast
  checks every mount except `/live` with the backend (`POST /dj/guests/stream-auth`, url auth
  in `icecast.xml.template`): only an active DJ's own password works on their own mount.
  `/live` has Tyler's password in icecast's config, so it works with the backend down, and no
  DJ password works on it. The stream password is kept as is (their booth shows it), not
  hashed; it's only good for streaming.
- **Knowing who's on**: the watcher matches each live mount against active DJs' mounts (and
  `/live` to Tyler's profile) and tags its set (`dj_set_guests`).
- **Several at once**: someone else being on doesn't stop a DJ going live: they get their
  own room next to the other one (Live rooms above). Their booth says who else is on. If
  butt drops and reconnects between two polls, that's two sets in the same room.
- **Their booth** (`opiumden.live/booth`), in tabs: Setup (the checklist, with the Tailscale
  invite, butt settings, and show or renew the stream password), Go live (on air or not, and
  who else is; the live set's cover and alert), their sets to title, describe, cover, trim, make private or
  delete, their page (name, bio, photo, links), and their account (email, login password).
  Website side: `website/docs/OPIUM_DEN.md#djs`. The middle part is the DJ admin
  page's pieces, limited to theirs.
- **Playing together** (a b2b off one DJ's decks): whoever's stream it is adds the other DJs
  to the set, from their booth while it's on ("On air now", Played with) or any time after
  (Your sets); Tyler can on any set, from the DJ admin page. The set then names everyone
  ("Tyler b2b Tracepoint") and is on all their pages. It stays the streaming DJ's: the
  added ones can't edit or delete it, but can take themselves off from their own booth.
  It's per set, so if butt drops and reconnects the new set needs them added again. Kept
  in `dj_set_co_djs`. Details: `pi/docs/api.md#dj-stream`.
- **Private sets**: "Make private" on one of their sets takes it out of the past sets and
  its DJs' pages, and its page, audio and cover stop working for anyone but its DJs and Tyler
  (the DJ admin page still lists it, marked Private). "Make public" puts it back. It's a
  flag on the set (`dj_sets.is_private`, added by the `m0006` migration); the file stays
  where it is. Details: `pi/docs/api.md#dj-stream`.
- **Alerts**: a DJ can send a live alert (email and phones) once per set, only while they're on air.
  The default subject is "<name>'s live in the den". They see how many people it goes to,
  never who.
- **Auto start**: butt going live whenever there's sound means a DJ's practice goes
  public and gets recorded too, just like Tyler's. The guide tells them; afterwards they can
  make the practice set private or delete it, or they start butt by hand.

### Looking after DJs

All from the DJ admin page (`opiumden.live/admin`), DJs:

- **Forgotten login password**: they reset it themselves: "Forgot your password?" on the
  booth's log in (or "Email me a reset link" under Account) emails a link that works once,
  for an hour (`app/dj_password_reset.py`). It needs mail set up (Live alerts below) and an
  email on their profile. Without those, Reset password here shows a new one once; send it
  to them, and they can change it in their booth.
  In the app it's "Forgot your password?" on its log in, with the link landing on
  `opiumden.live/reset`.
- **They delete it themselves**: in the app, under You, a DJ can delete their DJ account or their
  whole account. Their sets and recordings go with it, for good.
- **Their stream password got out**: they make a new one in their booth ("New stream
  password") and put it in butt.
- **Turning them off**: Turn off. Their login and tokens stop straight away, and icecast
  won't take their stream on its next connect (one already going carries on until it
  stops). Their page and sets stay up. Turn on brings them back. They can still reach
  fart-pi's shared ports over Tailscale: everyone's on one invite, so cutting off one person
  means removing them from fart-pi's share list in the Tailscale console (or revoking the
  invite, which cuts off everyone who used it, and handing out a new one).
- **Turning a request down**: deletes it, and the handle's free again.
- **Changing a handle**: not from the site, since it's their mount and their page's
  address. `create_dj_guest.py --username <login> --mount <new>` asks for a new login
  password too; then they change butt's mountpoint.

`scripts/create_dj_guest.py` does the same from the Pi, plus a couple of things the site
doesn't:

```bash
# a DJ made by hand: approved straight away, prints their stream password
docker exec -it website-backend-api python scripts/create_dj_guest.py --username tommy --name Tracepoint --mount tracepoint
# give an existing DJ a stream password you type in (32+ hex characters)
docker exec -it website-backend-api python scripts/create_dj_guest.py --username tommy --stream-password
# off and on again
docker exec -it website-backend-api python scripts/create_dj_guest.py --username tommy --disable
```

DJs made before sign-ups existed (Tommy) were marked approved by the `m0004` migration,
with no stream password. Theirs used to live in `dj-stream/.env` as `ICECAST_GUEST_MOUNTS`;
copy it over once with `--stream-password`, so their butt settings keep working.

## Reports and bans

The rooms and chat are open to anyone, so they've a few things to keep them ok, for the site and the app
alike. The rules people see are at `opiumden.live/rules`.

- **Blocked words**: a name or message with a slur in it isn't taken. Add one, a word a line, to
  `app/assets/blocked_words.txt`.
- **Reports**: from the app, on a message or someone in a room. Tyler gets an email (to
  `DJ_GUEST_REQUEST_EMAIL`), and they're listed on the DJ admin page. The rules promise a look
  within a day.
- **Bans**: from a report on the DJ admin page. They can't chat, come into a room or listen.
  Someone with an account is banned on every device; without one it's that browser, so it's
  a nuisance to get around rather than a wall. The same card lets them back in.

Endpoints: `pi/docs/api.md#dj-stream`.

## Live alerts

People can ask for an email when the stream's live, or a notification on their phone in the
app. Nothing goes out on its own (butt
starts the stream for any practice): each alert is written and sent by hand from the
DJ admin page, or by a DJ from their page while they're on air (DJs above).

- **Signing up**: in the live room (off air the box sits where the message box goes; while
  live it's "Get notified" in the chat's header), the "Get an email when we go live" link
  under the live section's live row, or `opiumden.live/alerts` on its own, which is a
  link worth sending people. Each asks "email me when": any DJ goes live (the default), or
  only one DJ (whoever's on air is listed first). There's no confirmation email: they're on
  the list straight away, and nothing's sent until the next alert. Anyone who shouldn't
  be there gets removed from the admin tab, which shows who each person's on for.
- **On a phone**: the app's Notifications screen (You), or "Notify me" on a DJ's page. No account or
  email needed. Expo's push service carries them, so the Pi needs no setup, but the app's build
  does (`mobile/docs/RELEASE.md`).
- **Who gets one**: everyone on for any DJ, plus the followers of the DJ it's about (the
  one on air, or before anyone is, whoever's sending). The send button's count is that, emails and phones together.
- **Sending**: DJ admin page, "Live alerts" (or a DJ's booth). An optional
  subject (default "<name>'s live in the den", named for whoever's on air, or the sender
  before anyone is; "Live in the den" if neither has a DJ profile),
  the message, Send. A written subject goes out as "Live now: <subject>"; the defaults go
  out as they are. Everyone gets their own copy, as html dressed like the den (cream
  background, the subject without "Live now:" as a big heading ending in a red dot, a small red "Opium Den
  · Live now" over it) with a plain text version alongside for mail apps that won't show
  html. It's the message, "Join the room here" (linked), and a footer with their own
  "Unsubscribe" link. One-click unsubscribe headers are on it too, so Gmail and Apple
  Mail show their own unsubscribe button.
  Sent while a set's recording, the subject and message also become that set's title
  and description (a blank subject keeps the title), and the set list reloads to show
  it. Change them there any time after.
- **Staying out of spam**: the emails say "the den" in the subject, body text and sender
  name (`MAIL_FROM`), never "opium" on its own, since drug words are a classic spam
  filter trigger. The small "Opium Den" label in the html is the place's name, and the
  links have `/opium-den/` in them, that's just the site's address. The html stays
  plain on purpose: inline styles, system fonts, no images, nothing loaded from
  elsewhere, links only to our own site, and a matching plain text part. The signup also
  tells people to mark it "not spam" if it lands there, which teaches their provider to
  trust the address.
- Emails go out one after another, 0.6 s apart, and the admin page waits for the whole
  batch: about a minute per 100 people. Cloudflare drops a request after 100 s, so past
  ~150 subscribers sending needs to move to a background job.
- Unsubscribing deletes the address. The admin tab lists everyone and can remove anyone.

Endpoints: `pi/docs/api.md#dj-stream`.

### Setting up email

Any SMTP provider works. Resend is the easy one: a free tier (check its current limits; it
was 3,000 a month and 100 a day) and sending from our own domain, so alerts come from
something like `den@tyler-schwenk.com` instead of a personal address.

1. Sign up at resend.com. **Domains > Add domain**, `tyler-schwenk.com`.
2. It lists DNS records (DKIM, and SPF on its `send.` subdomain). Add each in Cloudflare's
   DNS for the domain, set to **DNS only**, then hit verify in Resend. They're on their
   own names, so they don't touch the site's or the tunnel's records.
3. **API Keys > Create**, with sending access.
4. On fart-pi, in `pi/services/website-backend/.env`:
   ```
   SMTP_HOST=smtp.resend.com
   SMTP_PORT=587
   SMTP_USERNAME=resend
   SMTP_PASSWORD=<the api key, re_...>
   MAIL_FROM=The Den <den@tyler-schwenk.com>
   ```
5. `cd ~/tyler-schwenk.github.io/pi/services/website-backend && docker compose up -d`
   (recreates the container with the new settings).
6. Sign yourself up at `opiumden.live/alerts` and send a test from
   the admin tab. Check it lands in the inbox and not spam.

To use Gmail instead: `SMTP_HOST=smtp.gmail.com`, `SMTP_USERNAME` your address,
`SMTP_PASSWORD` an app password (Google account > Security > App passwords, needs 2-step
verification), and `MAIL_FROM` that same address, which every subscriber will see.

The same settings send the library's borrow requests (`website/docs/LIBRARY.md`), to
`LIBRARY_BORROW_EMAIL` in the same `.env`.

The free tiers cap a day's sending (Resend's at 100). An alert to more people than that
gets cut off partway, and the admin tab lists who it didn't reach.

The `dj_alert_subscribers` table is created on startup. A database from when signups
needed confirming still has `confirm_sent_at` and `confirmed_at` columns; the backend's
schema migrations drop them on startup (see `pi/docs/architecture.md`), keeping everyone
on the list.

## DJ laptop setup (Windows)

The laptop has rekordbox 7 and a DDJ-400. butt is free: https://danielnoethen.de/butt/
(Windows installer or portable zip).

### 1. rekordbox: send the master to the laptop too

With the DDJ-400 plugged in, open Preferences > Audio and turn on **PC MASTER OUT**
("output audio from the computer's built-in speakers and your DJ equipment"). The master
now plays on the DDJ and on the laptop's own output device, which is what butt captures.

### 2. butt: capture and server

Settings > Audio:
- **Audio device**: the laptop's own output device (the one PC MASTER OUT sends to). butt
  has captured what's playing on a WASAPI device since 0.1.33, so it lists output devices
  as well as inputs.
- Codec **MP3**, bitrate **320k**, samplerate **44100**, channels **stereo**.

Settings > Main > Server > Add:
- Type **Icecast**
- Address **192.168.1.116** (away from home: `fart-pi.taila4ff35.ts.net`, over Tailscale)
- Port **8010**
- Password: `ICECAST_SOURCE_PASSWORD` from `pi/services/dj-stream/.env` on fart-pi
- Icecast mountpoint **live**, Icecast user **source**

Settings > Stream:
- Tick **Start streaming if signal is present for 5 seconds**
- Tick **Stop streaming if signal is absent for 60 seconds**
- The signal thresholds (default -50 dB) are in the Audio tab

Leave butt running (it can start with Windows) and the stream follows the decks.

### Check it before trusting it

Play something and watch for:
1. butt's meter moving (it's capturing the master)
2. butt connecting by itself after ~5 s (status shows connected)
3. `curl http://192.168.1.116:8000/dj/status` showing `"live": true` within a few seconds
4. the live section (`opiumden.live`) showing "live now" and playing
5. after stopping for 60 s, butt disconnecting and a new set in the list (if it ran 2+ min)

If butt's meter doesn't move, or capturing the output only works with the laptop speakers
turned up, use a virtual cable instead: install VB-CABLE (free) and get PC MASTER OUT
playing into "CABLE Input". If rekordbox's audio preferences let you pick the PC output
device, pick it there; otherwise make "CABLE Input" Windows' default output while
streaming (other laptop sounds go into the stream too while it is). Then pick
"CABLE Output" as butt's audio device.

## Deploying on fart-pi

```bash
ssh tyler@192.168.1.116
cd ~/tyler-schwenk.github.io && git pull

# icecast
cd pi/services/dj-stream
cp .env.example .env
# fill both passwords with: openssl rand -hex 16
nano .env
docker compose up -d --build

# backend: picks up the new code and the /mnt/ssd/dj-sets mount
cd ../website-backend
docker compose up -d
curl http://localhost:8000/dj/status
```

The backend has to be running first (icecast joins its `website-backend_default`
network). `init_db()` creates the `dj_sets` table on a fresh database, but it never adds
columns to an existing table. On a database whose `dj_sets` predates the `description`
column, add it once:

```bash
docker exec website-backend-api python -c "import sqlite3; db = sqlite3.connect('/app/data/website_backend.db'); db.execute('ALTER TABLE dj_sets ADD COLUMN description TEXT'); db.commit()"
```

If UFW is enabled on fart-pi, let the laptop reach 8010 from the LAN:
`sudo ufw allow from 192.168.1.0/24 to any port 8010 proto tcp`.

## Troubleshooting

**Site says off air while butt says connected**
- `docker logs website-backend-api | grep "dj stream"`. "<mount> is live, recording to"
  says the watcher saw it. "can't read icecast status" means
  the backend can't see icecast: is `dj-stream-icecast` up, and on `website-backend_default`
  (`docker network inspect website-backend_default`)?
- Check butt's mountpoint is exactly `live` (or the DJ's handle). A mount that isn't an
  active DJ's is ignored.

**butt can't connect**
- Wrong password gives a 401 in butt's log. The source password is in
  `pi/services/dj-stream/.env`.
- From the laptop: `curl http://192.168.1.116:8010/status-json.xsl` should answer.
- Icecast's own logs: `docker exec dj-stream-icecast cat /var/log/icecast2/error.log`.

**A DJ's butt can't connect**
- "too many sources connected" in butt's log: 4 DJs are already on air (icecast's
  `<sources>`). It keeps retrying and gets on once one of them stops.
- A 401: their stream password or mountpoint is wrong (the mountpoint is just their handle,
  no slash; the password is the stream one from their booth, not their login), or their
  login's turned off. `docker logs website-backend-api | grep "dj DJs"` says "turned away
  a stream to ..." for each refusal. No line at all means icecast couldn't reach the
  backend: is `website-backend-api` up, and both containers on `website-backend_default`?
- Can't reach it at all: their laptop's Tailscale is off, the share wasn't accepted, or our
  ACLs don't let shared users reach 8010. From their laptop,
  `curl http://fart-pi.taila4ff35.ts.net:8010/status-json.xsl` should answer.

**Tyler's butt gets a 401 on /live**
- `/live` checks `ICECAST_SOURCE_PASSWORD` in icecast's own config, not the backend. Check
  butt's password and that the mountpoint is exactly `live`.

**Container exits right away**
- `docker logs dj-stream-icecast`. The entrypoint says which password is empty or not hex.

**Signing up says alerts aren't set up**
- `SMTP_HOST` or `MAIL_FROM` is empty in the backend's `.env`, or the container wasn't
  recreated after setting them (`docker compose up -d`).

**Sending says it couldn't reach the mail server**
- `docker logs website-backend-api | grep mailer` has the real error: a wrong
  password or api key is an authentication error, a typo in `SMTP_HOST` a name error.
- A refused address (`failed` in the send's answer) is usually the sender: `MAIL_FROM`'s
  domain has to be verified with the provider.

**Icecast's status page**: http://192.168.1.116:8010/ (admin pages under `/admin/`, user
`admin`, password `ICECAST_ADMIN_PASSWORD`). The backend's recorder and every relay listener
show up there as listeners.

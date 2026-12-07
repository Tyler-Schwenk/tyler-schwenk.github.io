# Mallard Quacks

Every time someone counts a mallard, the house quacks. The backend watches the mallard count,
and when it goes up the big speakers quack once per new mallard while both display screens
switch to the mallard counter and tick the number up with each quack, then go back to whatever
they were showing. Code: `pi/services/website-backend/app/mallard.py`; the screens:
`website/docs/DISPLAY.md` ("Mallard Count").

```
api.traderoutes.cards  <- polled every 10 s by website-backend (app/mallard.py)
                            |-- went up: POST /play/mallard/<clip> -> speaker agent on displaytop -> big speakers
                            '-- GET /mallard-count?after=<version> (long-poll) -> both kiosk screens take over
```

## How it works

- **Polling.** The backend reads the count every 10 s (`MALLARD_POLL_INTERVAL_S`), so a new
  mallard quacks within about 10 s. The counter's own site can't be read from a browser (no
  CORS headers), which is why the backend does it. A failed read is logged and the last count
  kept.
- **The baseline.** The first count after a backend restart is just remembered, so a restart
  never quacks. A count that goes down (the counter was corrected) moves the baseline without
  quacking.
- **A celebration.** When the count goes up, the backend announces a celebration: `from_count`,
  `to_count`, how many quacks, and its timeline. It starts 2.5 s after the announcement
  (`LEAD_IN_MS`, time for the screens to switch), quacks every 600 ms (`QUACK_INTERVAL_MS`),
  and holds the final number for 4 s (`HOLD_AFTER_MS`).
- **Big jumps.** At most 25 quacks (`MAX_QUACKS`), so a counting spree or a long outage doesn't
  quack for minutes. The number still counts all the way up, in bigger steps.
- **No overlaps.** Mallards counted during a celebration wait for it to end, then get their own
  on the next poll.
- **The sound.** One wav per celebration: the lead-in as silence, then the quack once per
  interval, so the speakers and the screens line up on the same timeline. It's built in memory
  from one quack sample and sent to the speaker agent as owner `mallard` (uploaded the first
  time each length is played). If the speakers are busy (entrance song, trash reminder) or
  displaytop is off, it's logged and the screens celebrate silently.
- **The screens.** Both kiosk screens long-poll `GET /mallard-count` (one request open per
  screen, answered within 25 s, or straight away when something changes). Each answer carries
  the backend's clock, so the screens line their ticking up with the quacks even if
  displaytop's clock drifts. Trash night still wins over a celebration.

All of it lives in memory in the backend's one worker. Nothing's stored.

## The quack

`app/assets/mallard_quack.wav` is the first quack of a female mallard's quack series, recorded
by Jonathon Jongsma at Powderhorn Park, Minneapolis (xeno-canto XC62258, via
[Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Anas_platyrhynchos_-_Mallard_-_XC62258.ogg)),
licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The cut clip is under
the same license. The full recording is in `input/mallard/XC62258.ogg` (gitignored), and the clip
was cut from it with this command. `-ss` goes before `-i` so the fades count from the start of the
clip; after `-i` they'd count from the start of the recording, and the fade-out would silence the
whole clip:

```bash
ffmpeg -ss 1.15 -t 0.47 -i input/mallard/XC62258.ogg \
  -af "aformat=channel_layouts=mono,afade=t=in:d=0.01,afade=t=out:st=0.42:d=0.05,loudnorm=I=-14:TP=-1" \
  -ar 44100 -c:a pcm_s16le pi/services/website-backend/app/assets/mallard_quack.wav
```

To swap the quack, replace the wav (mono or stereo, 16-bit, shorter than `QUACK_INTERVAL_MS`)
and redeploy the backend. The speaker agent's volume is the big speakers' knob, like every other
clip.

## Troubleshooting

```bash
ssh tyler@192.168.1.116 "docker logs website-backend 2>&1 | grep mallards | tail -20"
```

- **`mallards: couldn't read the count`**: api.traderoutes.cards is down or changed its answer.
  The screens keep the last count.
- **`mallards: speakers busy`**: something else was playing; that celebration was silent.
- **`mallards: couldn't quack`**: the speaker agent's unreachable (displaytop off, or
  `speaker-agent` stopped). See `speaker-agent.md`.
- **The screens don't take over**: the kiosk can't reach `api.tyler-schwenk.com`, or the backend
  isn't running the watcher (it starts with the app).

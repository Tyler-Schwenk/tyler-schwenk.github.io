# Peer Watch

fart-pi and displaytop keep an eye on each other and fix what they can, so the house keeps
running while nobody's home. displaytop also keeps a nightly backup of fart-pi. Code:
`pi/services/peer-watch/`.

```
displaytop  --watch-fart-pi.sh every 2 min-->  fart-pi    backend, tunnel, tailscale
fart-pi     --watch-displaytop.sh every 2 min-> displaytop kiosk, tailscale
displaytop  --backup-fart-pi.sh 03:30 nightly-> ~/fart-pi-backup on displaytop
```

Every check goes over the LAN (`192.168.1.116` and `192.168.1.192`), so it still works when
Tailscale is what's broken. Each machine reaches the other with its own key
(`~/.ssh/id_ed25519`, `<host>-peer-watch`) in the other's `authorized_keys`, and both have
passwordless sudo.

## What already looks after itself

- **fart-pi hangs**: the Pi 5's hardware watchdog reboots it after about a minute
  (`RuntimeWatchdogSec=1min`, on out of the box). displaytop's firmware has no usable
  watchdog (the `iTCO_wdt` driver loads but no `/dev/watchdog` appears)
- **A container crashes**: every container on fart-pi is `restart: unless-stopped`
- **Power cut**: fart-pi boots on its own when power comes back. displaytop rides it out on
  battery

## What peer watch fixes

A problem has to show up on 3 checks in a row (`FAILS_BEFORE_FIX`, about 6 min) before
anything's done. A machine that can't reach its own router skips the round, since then it
can't judge the other one.

**displaytop watching fart-pi** (`watch-fart-pi.sh`):

| Problem | Fix |
|---|---|
| `http://192.168.1.116:8000/health` doesn't answer | 3rd failure: `docker restart website-backend-api`. 6th: reboot the Pi |
| Backend fine on the LAN, but `https://api.tyler-schwenk.com/health` isn't (and the internet works) | `docker restart cloudflared-tunnel` |
| fart-pi up on the LAN but `tailscale ping fart-pi` fails | `sudo systemctl restart tailscaled` on fart-pi |

**fart-pi watching displaytop** (`watch-displaytop.sh`):

| Problem | Fix |
|---|---|
| `kiosk-run.sh` not running, or no `chrome` outside the 00:00 to 06:00 sleep window | reboot displaytop |
| displaytop up on the LAN but `tailscale ping displaytop` fails | `sudo systemctl restart tailscaled` on displaytop |

Either side reboots the other at most once every 6 h (`REBOOT_COOLDOWN_S`), so something a
reboot doesn't fix (a bad deploy, a dead disk) can't become a reboot loop. After that it just
logs "leaving it for a human".

What it can't fix: a machine that's off or not answering SSH at all. fart-pi's watchdog covers
a hang; a dead power supply needs someone at home. A smart plug on fart-pi that displaytop can
switch would add a remote power cycle.

State (failure counts, last reboot time) lives in `/var/lib/peer-watch/` on each machine.

## Backup

`backup-fart-pi.sh` runs on displaytop at 03:30 (`peer-watch-backup.timer`; `Persistent=true`
catches up after a missed night) and copies into `~/fart-pi-backup/`:

| Folder | What |
|---|---|
| `db/website_backend.db` | a consistent snapshot, from `sqlite3 .backup` on the Pi |
| `ssd/` | the rest of fart-pi's `/mnt/ssd` (media, the music library, dj sets, old db backups), minus `dental/` and `music/incoming/` (half-finished downloads) |
| `env/<service>/.env` | every service's secrets |
| `pac-tyler-data/` | the ride tracker's data |
| `last-backup` | when it last finished |

It never deletes anything from the backup, and refuses to run if `/mnt/ssd` isn't mounted on
the Pi, so a failed SSD can't empty it. displaytop also holds the password for the encrypted offsite backup on mattbot
(`~/.config/restic/mattbot-password`, `offsite-backup.md`). `dental/` stays out on purpose: its source is on Tyler's
laptop (`dental-records.md`).

To restore: copy `db/website_backend.db` to `/mnt/ssd/db/` with the backend stopped, the
`ssd/` folders back to `/mnt/ssd/`, and each `.env` to `pi/services/<service>/`.

## Setup

Both machines first need SSH keys to each other (see above; `ssh-keyscan` each into the other's
`known_hosts`). Then from the repo root on the Windows PC:

```bash
scp -r pi/services/peer-watch tyler@192.168.1.192:~/setup/
ssh tyler@192.168.1.192 "sudo bash ~/setup/peer-watch/install.sh"
scp -r pi/services/peer-watch tyler@192.168.1.116:~/setup/
ssh tyler@192.168.1.116 "sudo bash ~/setup/peer-watch/install.sh"
```

The install script picks the watch script from the hostname, installs everything to
`/usr/local/lib/peer-watch/`, and the backup timer only on displaytop. Updates are the same
`scp` and install; `pi/scripts/deploy.sh` doesn't handle it.

## Checking on it

```bash
journalctl -u peer-watch -n 30 --no-pager           # what it saw and did (either machine)
systemctl list-timers 'peer-watch*'                 # next runs
journalctl -u peer-watch-backup -n 5 --no-pager     # displaytop: last backup
cat ~/fart-pi-backup/last-backup                    # displaytop
```

A healthy round logs nothing.

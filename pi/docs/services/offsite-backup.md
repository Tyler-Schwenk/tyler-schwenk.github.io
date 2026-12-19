# Offsite Backup (mattbot)

fart-pi backs itself up every night to Kyle's mattbot (a Jetson Orin, shared into our tailnet,
`tailscale.md`), encrypted with restic, so a house fire or theft doesn't take everything. This
is on top of the nightly unencrypted copy on displaytop (`peer-watch.md`). Code:
`pi/services/offsite-backup/`.

```
fart-pi  --backup.sh 04:30 nightly, restic over sftp via tailscale-->  mattbot:/home/shared/tyler-backup/restic
```

## Why encrypted

Kyle, john and sirfartsalot all have sudo on mattbot, so anything stored there in the clear is
readable by them. The database isn't public: friends' emails and phone numbers (event RSVPs, DJ
alert signups), password hashes, DJ stream passwords, analytics, and private galleries, videos
and DJ sets. restic encrypts everything on fart-pi before it's sent, so mattbot only holds
ciphertext. The folder is `chmod 700` too, so other users can't delete it by accident.

## What's backed up

| What | From |
|---|---|
| A consistent database snapshot (`sqlite3 .backup`) | `/tmp/offsite-backup/website_backend.db` |
| Media, the music library, dj sets, old db backups | `/mnt/ssd`, minus the live db file, `dental/`, `lost+found/` and `music/incoming/` (half-finished downloads) |
| A full mirror of the git repo, all branches and history | `~/backup-cache/repo.git` (refreshed each run) |
| Ride tracker data | `~/pac-tyler-data` |

Left out on purpose: `dental/` (never leaves the Pi and Tyler's laptop, `dental-records.md`)
and every `.env` (secrets are backed up to displaytop only, not to someone else's machine).

Snapshots kept: 7 daily, 4 weekly, 6 monthly (`restic forget --prune` after each run). After
the first run only changed data is sent. About 10 GB to start.

## The password

The repo's password is in `~/.config/restic/mattbot-password` on fart-pi and on displaytop.
**Without it the backup can't be read by anyone, us included.** Those two copies are the only
ones, so if fart-pi's SD card dies, restore it from displaytop before setting anything up again.
To see it: `ssh tyler@displaytop.taila4ff35.ts.net cat .config/restic/mattbot-password`.

## Using it

From fart-pi (or any machine with restic, the password file and ssh access to mattbot):

```bash
export RESTIC_REPOSITORY=sftp:tyler@mattbot.tailaaa0c4.ts.net:/home/shared/tyler-backup/restic
export RESTIC_PASSWORD_FILE=~/.config/restic/mattbot-password
restic snapshots                                   # what's there
restic restore latest --target /tmp/restore        # everything, under /tmp/restore/<original paths>
restic restore latest --target /tmp/restore --include /tmp/offsite-backup   # just the db
restic check                                       # verify the repo
```

Restoring the database: stop the backend, copy the restored `website_backend.db` to
`/mnt/ssd/db/`, start it again. The git mirror restores with `git clone repo.git`.

## Setup

Already done on fart-pi. To redo it (new SD card, say), restore `~/.config/restic/mattbot-password`
from displaytop first, then from the repo root on the Windows PC:

```bash
scp -r pi/services/offsite-backup tyler@192.168.1.116:~/setup/
ssh tyler@192.168.1.116 "sudo bash ~/setup/offsite-backup/install.sh"
```

It runs as `tyler` (who can read everything on the SSD) and installs `restic` and
`offsite-backup.timer` (04:30, `Persistent=true` catches up after a missed night). fart-pi
reaches mattbot through Tailscale SSH, so mattbot needs no keys or home folder for us. The repo
itself was created once with `restic init`.

## Checking on it

```bash
journalctl -u offsite-backup -n 30 --no-pager     # last run
systemctl list-timers offsite-backup.timer        # next run
```

If mattbot's off or the share was revoked, the run fails and the next night tries again.

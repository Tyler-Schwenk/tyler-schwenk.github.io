#!/usr/bin/env bash
# runs on fart-pi nightly (offsite-backup.timer). an encrypted restic backup of the database,
# the ssd's media and a mirror of the git repo, to kyle's mattbot over tailscale. mattbot only
# ever sees encrypted data. see pi/docs/services/offsite-backup.md.
set -euo pipefail

export RESTIC_REPOSITORY="sftp:tyler@mattbot.tailaaa0c4.ts.net:/home/shared/tyler-backup/restic"
export RESTIC_PASSWORD_FILE="$HOME/.config/restic/mattbot-password"
DB_FILE="/mnt/ssd/db/website_backend.db"
SNAPSHOT_DIR="/tmp/offsite-backup"
SSD="/mnt/ssd"
REPO_URL="https://github.com/Tyler-Schwenk/tyler-schwenk.github.io.git"
MIRROR="$HOME/backup-cache/repo.git"

mountpoint -q "$SSD" || { echo "$SSD isn't mounted, not backing up. check the ssd"; exit 1; }

# sqlite's .backup gives a consistent copy while the backend keeps writing
mkdir -p "$SNAPSHOT_DIR"
trap 'rm -rf "$SNAPSHOT_DIR"' EXIT
sqlite3 "$DB_FILE" ".backup $SNAPSHOT_DIR/website_backend.db"

if [[ -d "$MIRROR" ]]; then
  git -C "$MIRROR" remote update --prune
else
  git clone --mirror "$REPO_URL" "$MIRROR"
fi

# dental stays off mattbot entirely, and the .env secrets are only backed up to displaytop
restic backup --tag nightly \
  --exclude "$DB_FILE" --exclude "$SSD/dental" --exclude "$SSD/lost+found" --exclude "$SSD/music/incoming" \
  "$SNAPSHOT_DIR" "$SSD" "$MIRROR" "$HOME/pac-tyler-data"

restic forget --tag nightly --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune

#!/usr/bin/env bash
# runs on displaytop nightly (peer-watch-backup.timer). copies fart-pi's database, the ssd's
# media and every service's .env to ~/fart-pi-backup, so an sd card or ssd failure on the pi
# doesn't lose anything. see pi/docs/services/peer-watch.md.
set -euo pipefail

PEER_HOST="tyler@192.168.1.116"
DEST="$HOME/fart-pi-backup"
DB_FILE="/mnt/ssd/db/website_backend.db"
SNAPSHOT="/tmp/website_backend.nightly.db"
SSD="/mnt/ssd"
REPO="/home/tyler/tyler-schwenk.github.io"
SSH_OPTS="-o BatchMode=yes -o ConnectTimeout=10"
# rsync never deletes here: if the pi's ssd ever mounted empty, a mirror would wipe the backup
RSYNC=(rsync -a --rsync-path="sudo -n rsync" -e "ssh $SSH_OPTS")

mkdir -p "$DEST/db" "$DEST/ssd" "$DEST/env"

# shellcheck disable=SC2086
ssh $SSH_OPTS "$PEER_HOST" "mountpoint -q $SSD" \
  || { echo "fart-pi's $SSD isn't mounted (or the pi's unreachable), not backing up. check the ssd on the pi"; exit 1; }

# sqlite's .backup gives a consistent copy while the backend keeps writing
# shellcheck disable=SC2086
ssh $SSH_OPTS "$PEER_HOST" "sudo -n sqlite3 $DB_FILE '.backup $SNAPSHOT'"
"${RSYNC[@]}" "$PEER_HOST:$SNAPSHOT" "$DEST/db/website_backend.db"
# shellcheck disable=SC2086
ssh $SSH_OPTS "$PEER_HOST" "sudo -n rm -f $SNAPSHOT"

# dental is left out: its source is on tyler's laptop and it shouldn't spread further
"${RSYNC[@]}" --exclude /db/website_backend.db --exclude /dental --exclude /lost+found --exclude /music/incoming \
  "$PEER_HOST:$SSD/" "$DEST/ssd/"
"${RSYNC[@]}" --relative "$PEER_HOST:$REPO/pi/services/./*/.env" "$DEST/env/"
"${RSYNC[@]}" "$PEER_HOST:/home/tyler/pac-tyler-data" "$DEST/"

date -Is > "$DEST/last-backup"
echo "backed up fart-pi to $DEST ($(du -sh "$DEST" | cut -f1))"

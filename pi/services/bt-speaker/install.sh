#!/bin/bash
# installs or updates the bluetooth speaker on displaytop. safe to re-run, paired phones are kept.
# needs the speaker agent installed first, for /etc/asound.conf. from the repo root:
#   scp -r pi/services/bt-speaker tyler@192.168.1.192:~/setup/
#   ssh tyler@192.168.1.192 "sudo bash ~/setup/bt-speaker/install.sh"
#
# see pi/docs/services/bt-speaker.md.
set -euo pipefail

KIOSK_USER="tyler"
INSTALL_DIR="/home/$KIOSK_USER/bt-speaker"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BLUEZ_CONF="/etc/bluetooth/main.conf"
# audio/video major class, loudspeaker minor class, so phones show a speaker icon
DEVICE_CLASS="0x000414"

if [ "$(id -u)" -ne 0 ]; then
  echo "run as root (sudo): it installs packages and systemd units." >&2
  exit 1
fi
if [ ! -f /etc/asound.conf ]; then
  echo "no /etc/asound.conf: install the speaker agent first (pi/services/speaker-agent/install.sh)." >&2
  exit 1
fi

DEBIAN_FRONTEND=noninteractive apt-get install -y -q bluez bluez-alsa-utils python3-dbus python3-gi >/dev/null

sed -i -E "s/^#?Class = .*/Class = $DEVICE_CLASS/" "$BLUEZ_CONF"
# lets a phone that forgot us pair again without forgetting it here first
sed -i -E "s/^#?JustWorksRepairing = .*/JustWorksRepairing = always/" "$BLUEZ_CONF"

for unit in bluealsa bluealsa-aplay; do
  install -d "/etc/systemd/system/$unit.service.d"
  install -m 644 "$SCRIPT_DIR/overrides/$unit.conf" "/etc/systemd/system/$unit.service.d/bt-speaker.conf"
done

install -d -o "$KIOSK_USER" -g "$KIOSK_USER" "$INSTALL_DIR"
install -m 755 -o "$KIOSK_USER" -g "$KIOSK_USER" "$SCRIPT_DIR/bt_speaker.py" "$INSTALL_DIR/bt_speaker.py"
install -m 644 "$SCRIPT_DIR/bt-speaker.service" /etc/systemd/system/bt-speaker.service

systemctl daemon-reload
systemctl enable bluetooth bluealsa bluealsa-aplay bt-speaker.service >/dev/null
systemctl restart bluetooth
systemctl restart bluealsa bluealsa-aplay bt-speaker
echo "bt speaker running. check it: journalctl -u bt-speaker -u bluealsa-aplay -n 20 --no-pager"

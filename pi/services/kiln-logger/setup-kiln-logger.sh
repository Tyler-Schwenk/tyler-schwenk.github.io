#!/bin/bash
# one-shot, idempotent setup that turns a Raspberry Pi 3B+ on Raspberry Pi OS Lite into
# the kiln logger (castpi): it reads the kiln's thermocouple and sends every reading to
# fart-pi. safe to re-run.
#
# the sd card has to be writable first, and the token has to be in place. see
# pi/docs/services/kiln-logger.md for the full steps. the last step makes the card
# read-only again from the next boot, so the pi survives being unplugged at any moment.
#
# wifi credentials aren't handled here (they're a secret). the runbook has the one nmcli
# command that adds them.
set -euo pipefail

KILN_USER="tyler"
KILN_HOSTNAME="castpi"
TOKEN_FILE="/etc/kiln-logger/token"
CONFIG_FILE="/boot/firmware/config.txt"
# spi0 with chip select on gpio5 (pin 29)
SPI_OVERLAY_LINE="dtoverlay=spi0-1cs,cs0_pin=5"
RESTART_DELAY_S=5
# logs live in ram only (the sd card is read-only anyway), capped so they can't eat it
JOURNAL_RUNTIME_MAX_USE="30M"
KILN_HOME="/home/$KILN_USER"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGGER_SRC="$SCRIPT_DIR/kiln_logger.py"
LOGGER="/usr/local/bin/kiln_logger.py"

# left over from when this pi was the opium den tv's airplay receiver
OLD_CAST_SERVICES=(uxplay.service castpi-splash.service)
OLD_CAST_FILES=(
  /etc/systemd/system/uxplay.service
  /etc/systemd/system/castpi-splash.service
  /etc/udev/rules.d/90-castpi-hdmi.rules
  /usr/local/bin/castpi-hdmi.sh
  /usr/local/bin/castpi_splash.py
)
OLD_CAST_PACKAGES=(
  uxplay gstreamer1.0-libav gstreamer1.0-plugins-base gstreamer1.0-plugins-good
  gstreamer1.0-plugins-bad gstreamer1.0-alsa gstreamer1.0-tools python3-pil
)

if [ "$(id -u)" -ne 0 ]; then
  echo "run as root (sudo). it installs packages and writes system config." >&2
  exit 1
fi
if ! id "$KILN_USER" >/dev/null 2>&1; then
  echo "user $KILN_USER doesn't exist. create it in raspberry pi imager's settings when flashing, then re-run." >&2
  exit 1
fi
if [ ! -f "$LOGGER_SRC" ]; then
  echo "can't find $LOGGER_SRC. copy the whole kiln-logger folder over, not just this script." >&2
  exit 1
fi
if [ ! -s "$TOKEN_FILE" ]; then
  echo "$TOKEN_FILE is missing or empty. put KILN_TOKEN from fart-pi's backend .env in it (see the runbook), then re-run." >&2
  exit 1
fi
# raspi-config reports 0 when the read-only overlay is active
if [ "$(raspi-config nonint get_overlay_now)" -eq 0 ]; then
  echo "the sd card is read-only right now, so nothing this script writes would survive a reboot." >&2
  echo "turn it off first: sudo raspi-config nonint disable_overlayfs && sudo reboot, then re-run." >&2
  exit 1
fi
# /boot/firmware stays read-only (from fstab) even with the overlay off. this remount
# only lasts until the next reboot
mount -o remount,rw /boot/firmware

echo "== passwordless sudo for $KILN_USER (so the pi can be maintained over ssh)"
sudoers_file="/etc/sudoers.d/$KILN_USER-nopasswd"
echo "$KILN_USER ALL=(ALL) NOPASSWD:ALL" > "$sudoers_file.tmp"
# visudo validates first: a broken sudoers file would lock sudo out entirely
visudo -cf "$sudoers_file.tmp" >/dev/null
install -m 440 "$sudoers_file.tmp" "$sudoers_file"
rm -f "$sudoers_file.tmp"

echo "== hostname $KILN_HOSTNAME"
# pi os runs cloud-init, which would put the imager's hostname back on a later boot
install -d /etc/cloud/cloud.cfg.d
echo "preserve_hostname: true" > /etc/cloud/cloud.cfg.d/99-preserve-hostname.cfg
hostnamectl set-hostname "$KILN_HOSTNAME"
if grep -q '^127\.0\.1\.1' /etc/hosts; then
  sed -i "s/^127\.0\.1\.1.*/127.0.1.1\t$KILN_HOSTNAME/" /etc/hosts
else
  printf '127.0.1.1\t%s\n' "$KILN_HOSTNAME" >> /etc/hosts
fi

echo "== remove the old airplay receiver, if it's still here"
for service in "${OLD_CAST_SERVICES[@]}"; do
  systemctl disable --now "$service" >/dev/null 2>&1 || true
done
rm -f "${OLD_CAST_FILES[@]}"
installed_old_packages=()
for pkg in "${OLD_CAST_PACKAGES[@]}"; do
  if dpkg -s "$pkg" >/dev/null 2>&1; then
    installed_old_packages+=("$pkg")
  fi
done
if [ "${#installed_old_packages[@]}" -gt 0 ]; then
  DEBIAN_FRONTEND=noninteractive apt-get purge -y "${installed_old_packages[@]}"
fi
systemctl daemon-reload
udevadm control --reload

echo "== packages"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y python3-spidev overlayroot
DEBIAN_FRONTEND=noninteractive apt-get autoremove --purge -y

echo "== network: retry wifi forever, keep cloud-init off our config"
echo "network: {config: disabled}" > /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg
# networkmanager gives up after 4 tries by default. after a power cut the router takes
# minutes to come back, so the pi would boot, give up, and sit offline
wifi_connections="$(nmcli -t -f NAME,TYPE connection show | awk -F: '$2 == "802-11-wireless" {print $1}')"
while IFS= read -r wifi_con; do
  if [ -n "$wifi_con" ]; then
    nmcli connection modify "$wifi_con" connection.autoconnect yes connection.autoconnect-retries 0
  fi
done <<< "$wifi_connections"
if [ -z "$wifi_connections" ]; then
  echo "no wifi connection saved yet. add one before moving the pi off ethernet (see the runbook)." >&2
fi

echo "== spi on at boot"
if ! grep -qxF "$SPI_OVERLAY_LINE" "$CONFIG_FILE"; then
  printf '\n[all]\n%s\n' "$SPI_OVERLAY_LINE" >> "$CONFIG_FILE"
fi

echo "== token permissions"
chown "$KILN_USER:$KILN_USER" "$TOKEN_FILE"
chmod 600 "$TOKEN_FILE"

echo "== kiln-logger service"
install -m 755 "$LOGGER_SRC" "$LOGGER"
# no dependency on the network: it samples from boot and buffers until wifi and fart-pi
# are there. StartLimitIntervalSec=0 means systemd never gives up restarting it
cat > /etc/systemd/system/kiln-logger.service <<UNIT
[Unit]
Description=kiln temperature logger
StartLimitIntervalSec=0

[Service]
User=$KILN_USER
SupplementaryGroups=spi
ExecStart=/usr/bin/python3 -u $LOGGER
Restart=always
RestartSec=$RESTART_DELAY_S

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable kiln-logger.service >/dev/null

echo "== ssh: keys only (skipped if no key is installed, so we can't lock ourselves out)"
authorized_keys="$KILN_HOME/.ssh/authorized_keys"
if [ -s "$authorized_keys" ]; then
  # 10- sorts before any later drop-in, and sshd takes the first value it sees
  cat > /etc/ssh/sshd_config.d/10-castpi.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
EOF
  sshd -t
  systemctl reload ssh
else
  echo "no $authorized_keys yet, leaving password ssh login on. add your key (see the runbook) and re-run." >&2
fi

echo "== journal in ram only"
install -d /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/castpi.conf <<EOF
[Journal]
Storage=volatile
RuntimeMaxUse=$JOURNAL_RUNTIME_MAX_USE
EOF
systemctl restart systemd-journald

echo "== read-only sd card (takes effect on reboot, so pulling the plug can't corrupt it)"
# root becomes a ram overlay on top of the card and /boot/firmware is mounted read-only.
# the hardware watchdog (pi os default, 1 min) already reboots the pi if it hangs
raspi-config nonint enable_overlayfs
# enable_bootro appends ",ro" every time it runs, so only call it when it isn't set yet
# (raspi-config reports 0 when it is)
if [ "$(raspi-config nonint get_bootro_conf)" -ne 0 ]; then
  raspi-config nonint enable_bootro
fi

echo "done. reboot to apply: sudo reboot"

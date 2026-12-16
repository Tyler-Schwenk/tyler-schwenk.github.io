# Bluetooth Speaker

Phones can pair with displaytop and play music through the big speakers, like any bluetooth
speaker. Pairing is started from the admin page's Speakers tab. House clips (entrance song, trash
reminder, quacks) still play while music is on: the music drops 15 dB under the clip and comes
back up after. Code: `pi/services/bt-speaker/`.

## How it fits together

- **bluetoothd** (BlueZ) runs the radio, the laptop's Intel AX201. `install.sh` sets its class to
  loudspeaker, so phones show a speaker icon, and `JustWorksRepairing = always` in
  `/etc/bluetooth/main.conf`, so a phone that forgot the speakers can pair again.
- **bluealsa** receives a phone's A2DP stream (`-p a2dp-sink` only, SBC). **bluealsa-aplay** plays
  it into the `bt_music` ALSA device, with software volume so the phone's own buttons set the
  music's level. `--single-audio` lets one phone play at a time. Both are the packaged units with
  drop-ins from `overrides/`.
- **`bt_music`** is defined in `/etc/asound.conf`, which the speaker agent installs
  (`pi/services/speaker-agent/asound.conf`). It goes through a softvol control called
  `Bluetooth Music` into the same dmix the speaker agent plays clips into. The speaker agent sets
  that control to -15 dB while a clip plays (`pi/docs/services/speaker-agent.md`).
- **bt-speaker** (`bt_speaker.py`, a systemd service, user `tyler`) is the pairing agent bluez
  asks before letting a phone in, plus a small HTTP API. It names the adapter `House Speakers` and
  keeps it hidden. Pairing opens a 2 minute window (`PAIRING_WINDOW_S`) where the speakers are
  discoverable and pairable, and bluez closes it by itself. A phone pairing during the window is
  accepted with no code and trusted, so it reconnects later by itself. Outside the window new
  phones are refused. It registers again whenever bluetoothd restarts.

## HTTP API

Port **8772**, all interfaces, no auth, LAN only like the speaker agent. The backend's
`/bluetooth` endpoints call it (`BT_SPEAKER_URL` in `app/config.py`, see `pi/docs/api.md`).

| Request | Response |
|---|---|
| `GET /status` | `{"name", "pairing": bool, "pairing_left_s": int, "devices": [{"address", "name", "connected"}]}`, paired phones only, connected first |
| `POST /pairing/start` | Opens the pairing window and answers with the status |
| `POST /pairing/stop` | Closes it |
| `POST /devices/<MAC>/disconnect` | Drops the phone's connection. It stays paired |
| `DELETE /devices/<MAC>` | Forgets the phone |

A bluez failure answers 502 with bluez's message.

## Install and update

Install the speaker agent first, since it owns `/etc/asound.conf`. From the repo root:

```bash
scp -r pi/services/speaker-agent pi/services/bt-speaker tyler@192.168.1.192:~/setup/
ssh tyler@192.168.1.192 "sudo bash ~/setup/speaker-agent/install.sh && sudo bash ~/setup/bt-speaker/install.sh"
```

`install.sh` installs the packages, sets up bluez and the bluealsa drop-ins, and restarts
bluetooth. Paired phones are kept in `/var/lib/bluetooth`.

## Troubleshooting

```bash
ssh tyler@192.168.1.192 "systemctl status bt-speaker bluealsa bluealsa-aplay --no-pager"
ssh tyler@192.168.1.192 "journalctl -u bt-speaker -u bluealsa-aplay -u bluetooth -n 40 --no-pager"
ssh tyler@192.168.1.192 "curl -s localhost:8772/status"
ssh tyler@192.168.1.192 "bluealsa-aplay -L"                        # phones streaming right now
ssh tyler@192.168.1.192 "amixer -c PCH sget 'Bluetooth Music'"     # 0 dB normally, -15 dB under a clip
```

- **Phone can't find it**: start pairing on the admin page first. It only shows up for 2 minutes.
- **Connected but silent**: check `bluealsa-aplay`'s log. "Device or resource busy" means
  something opened the card directly instead of through `/etc/asound.conf`'s mix.
- **Music stuck quiet**: the speaker agent turns it back up when a clip ends. If it was restarted
  mid-clip, its startup sets it back to 0 dB.

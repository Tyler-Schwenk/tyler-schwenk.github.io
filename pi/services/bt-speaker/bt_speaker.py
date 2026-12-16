"""bt speaker: lets phones pair with displaytop and play music through the big speakers.

runs on displaytop as a systemd service. bluez does the bluetooth, bluealsa turns a phone's a2dp
stream into audio, and bluealsa-aplay plays it into the shared mix (see speaker-agent/asound.conf).
this service is the pairing agent bluez asks before letting a phone in, plus a small api the
website backend calls from the admin page.

    GET    /status                 {"name", "pairing", "pairing_left_s", "devices"}
    POST   /pairing/start          discoverable and pairable for PAIRING_WINDOW_S
    POST   /pairing/stop           hidden again
    POST   /devices/<mac>/disconnect
    DELETE /devices/<mac>          forget it, it has to pair again to come back

phones can only pair during a pairing window, so neighbours can't take over the speakers. once
paired they reconnect by themselves. lan only, no auth, like the speaker agent.
see pi/docs/services/bt-speaker.md.
"""

import json
import logging
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import dbus
import dbus.mainloop.glib
import dbus.service
from gi.repository import GLib

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("bt-speaker")

LISTEN_HOST = "0.0.0.0"
LISTEN_PORT = 8772

SPEAKER_NAME = "House Speakers"
PAIRING_WINDOW_S = 120

BLUEZ = "org.bluez"
ADAPTER_PATH = "/org/bluez/hci0"
ADAPTER_IFACE = "org.bluez.Adapter1"
DEVICE_IFACE = "org.bluez.Device1"
AGENT_IFACE = "org.bluez.Agent1"
AGENT_PATH = "/bt_speaker/agent"
# no screen or keyboard on our side, so phones get "just works" pairing
AGENT_CAPABILITY = "NoInputNoOutput"
PROPS_IFACE = "org.freedesktop.DBus.Properties"
OBJECT_MANAGER_IFACE = "org.freedesktop.DBus.ObjectManager"

STATUS_ROUTE = "/status"
PAIRING_ROUTE = re.compile(r"^/pairing/(?P<action>start|stop)$")
MAC = r"(?P<mac>[0-9A-F]{2}(?::[0-9A-F]{2}){5})"
DISCONNECT_ROUTE = re.compile(rf"^/devices/{MAC}/disconnect$")
DEVICE_ROUTE = re.compile(rf"^/devices/{MAC}$")


class Rejected(dbus.DBusException):
    """the answer bluez expects from an agent saying no."""

    _dbus_error_name = "org.bluez.Error.Rejected"


class BlueZ:
    """the adapter and its devices, over the system bus."""

    def __init__(self, bus: dbus.SystemBus) -> None:
        """remembers the bus, nothing's touched until setup."""
        self._bus = bus
        self._pairing_until_s = 0.0

    def _adapter_props(self) -> dbus.Interface:
        """the adapter's properties interface."""
        return dbus.Interface(self._bus.get_object(BLUEZ, ADAPTER_PATH), PROPS_IFACE)

    def _device_path(self, mac: str) -> str:
        """where bluez keeps a device, like /org/bluez/hci0/dev_AA_BB_..."""
        return f"{ADAPTER_PATH}/dev_{mac.replace(':', '_')}"

    def setup(self) -> None:
        """powers the adapter, names it, and starts hidden.

        side effects:
            changes the adapter's alias, power and visibility.
        """
        props = self._adapter_props()
        props.Set(ADAPTER_IFACE, "Powered", dbus.Boolean(True))
        props.Set(ADAPTER_IFACE, "Alias", SPEAKER_NAME)
        props.Set(ADAPTER_IFACE, "DiscoverableTimeout", dbus.UInt32(PAIRING_WINDOW_S))
        props.Set(ADAPTER_IFACE, "PairableTimeout", dbus.UInt32(PAIRING_WINDOW_S))
        self.set_pairing(False)

    def set_pairing(self, on: bool) -> None:
        """opens or closes the pairing window. bluez closes it by itself after PAIRING_WINDOW_S.

        args:
            on: whether phones can find it and pair.
        """
        props = self._adapter_props()
        props.Set(ADAPTER_IFACE, "Pairable", dbus.Boolean(on))
        props.Set(ADAPTER_IFACE, "Discoverable", dbus.Boolean(on))
        self._pairing_until_s = time.monotonic() + PAIRING_WINDOW_S if on else 0.0
        log.info("pairing %s", "open" if on else "closed")

    def is_pairable(self) -> bool:
        """whether the pairing window's open right now."""
        return bool(self._adapter_props().Get(ADAPTER_IFACE, "Pairable"))

    def trust(self, device_path: str) -> None:
        """marks a device trusted, so bluez lets it reconnect without asking the agent."""
        props = dbus.Interface(self._bus.get_object(BLUEZ, device_path), PROPS_IFACE)
        props.Set(DEVICE_IFACE, "Trusted", dbus.Boolean(True))

    def is_paired(self, device_path: str) -> bool:
        """whether a device has finished pairing."""
        props = dbus.Interface(self._bus.get_object(BLUEZ, device_path), PROPS_IFACE)
        return bool(props.Get(DEVICE_IFACE, "Paired"))

    def status(self) -> dict:
        """the api's /status body: the name, the pairing window, and the paired phones."""
        manager = dbus.Interface(self._bus.get_object(BLUEZ, "/"), OBJECT_MANAGER_IFACE)
        devices = []
        for path, ifaces in manager.GetManagedObjects().items():
            device = ifaces.get(DEVICE_IFACE)
            if not device or not path.startswith(ADAPTER_PATH) or not device.get("Paired"):
                continue
            devices.append({
                "address": str(device["Address"]),
                "name": str(device.get("Alias", device["Address"])),
                "connected": bool(device.get("Connected")),
            })
        devices.sort(key=lambda d: (not d["connected"], d["name"].lower()))
        discoverable = bool(self._adapter_props().Get(ADAPTER_IFACE, "Discoverable"))
        left_s = max(0, round(self._pairing_until_s - time.monotonic())) if discoverable else 0
        return {"name": SPEAKER_NAME, "pairing": discoverable, "pairing_left_s": left_s, "devices": devices}

    def disconnect(self, mac: str) -> None:
        """drops a phone's connection. it stays paired and can connect again."""
        device = dbus.Interface(self._bus.get_object(BLUEZ, self._device_path(mac)), DEVICE_IFACE)
        device.Disconnect()
        log.info("disconnected %s", mac)

    def forget(self, mac: str) -> None:
        """unpairs a phone."""
        adapter = dbus.Interface(self._bus.get_object(BLUEZ, ADAPTER_PATH), ADAPTER_IFACE)
        adapter.RemoveDevice(self._device_path(mac))
        log.info("forgot %s", mac)


class PairingAgent(dbus.service.Object):
    """what bluez asks before a phone pairs or connects. says yes only during the pairing window,
    or to phones that already paired."""

    def __init__(self, bus: dbus.SystemBus, bluez: BlueZ) -> None:
        """exports the agent at AGENT_PATH."""
        super().__init__(bus, AGENT_PATH)
        self._bluez = bluez

    def _allow_pairing(self, device: str) -> None:
        """lets a new phone pair if the window's open, and trusts it for next time."""
        if not self._bluez.is_pairable():
            log.info("refused pairing from %s: the pairing window's closed", device)
            raise Rejected("pairing window closed, open it from the admin page")
        self._bluez.trust(device)
        log.info("paired %s", device)

    @dbus.service.method(AGENT_IFACE, in_signature="", out_signature="")
    def Release(self) -> None:  # noqa: N802
        """bluez let go of the agent."""

    @dbus.service.method(AGENT_IFACE, in_signature="ou", out_signature="")
    def RequestConfirmation(self, device: str, passkey: int) -> None:  # noqa: N802
        """a phone with a screen wants to pair."""
        self._allow_pairing(device)

    @dbus.service.method(AGENT_IFACE, in_signature="o", out_signature="")
    def RequestAuthorization(self, device: str) -> None:  # noqa: N802
        """a phone wants to pair with just works."""
        self._allow_pairing(device)

    @dbus.service.method(AGENT_IFACE, in_signature="os", out_signature="")
    def AuthorizeService(self, device: str, uuid: str) -> None:  # noqa: N802
        """a phone wants a profile, like a2dp. fine once it's paired."""
        if not self._bluez.is_paired(device):
            raise Rejected("not paired")
        self._bluez.trust(device)

    @dbus.service.method(AGENT_IFACE, in_signature="o", out_signature="s")
    def RequestPinCode(self, device: str) -> str:  # noqa: N802
        """old phones without just works."""
        self._allow_pairing(device)
        return "0000"

    @dbus.service.method(AGENT_IFACE, in_signature="o", out_signature="u")
    def RequestPasskey(self, device: str) -> int:  # noqa: N802
        """never asked of NoInputNoOutput, but bluez wants it there."""
        self._allow_pairing(device)
        return dbus.UInt32(0)

    @dbus.service.method(AGENT_IFACE, in_signature="ouq", out_signature="")
    def DisplayPasskey(self, device: str, passkey: int, entered: int) -> None:  # noqa: N802
        """no screen to show it on."""

    @dbus.service.method(AGENT_IFACE, in_signature="os", out_signature="")
    def DisplayPinCode(self, device: str, pincode: str) -> None:  # noqa: N802
        """no screen to show it on."""

    @dbus.service.method(AGENT_IFACE, in_signature="", out_signature="")
    def Cancel(self) -> None:  # noqa: N802
        """the phone gave up pairing."""


def register_agent(bus: dbus.SystemBus, bluez: BlueZ) -> None:
    """sets up the adapter and registers the agent as the default. bluetoothd forgets both when it
    restarts, so this runs again whenever it comes back."""
    bluez.setup()
    manager = dbus.Interface(bus.get_object(BLUEZ, "/org/bluez"), "org.bluez.AgentManager1")
    manager.RegisterAgent(AGENT_PATH, AGENT_CAPABILITY)
    manager.RequestDefaultAgent(AGENT_PATH)
    log.info("agent registered, speakers show up as %r while pairing", SPEAKER_NAME)


def make_handler(bluez: BlueZ) -> type[BaseHTTPRequestHandler]:
    """the http api, see the module docstring."""

    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, status: int, body: dict) -> None:
            """writes a json response."""
            payload = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def _run(self, action) -> None:
            """runs a bluez call and answers with the status, or a 502 saying what bluez said."""
            try:
                action()
                self._send_json(200, bluez.status())
            except dbus.DBusException as exc:
                log.error("%s %s failed: %s", self.command, self.path, exc)
                self._send_json(502, {"error": f"bluez refused: {exc.get_dbus_message()}. check `journalctl -u bt-speaker -u bluetooth` on displaytop"})

        def do_GET(self) -> None:
            """answers GET /status."""
            if self.path != STATUS_ROUTE:
                self._send_json(404, {"error": f"unknown route {self.path}, try GET {STATUS_ROUTE}"})
                return
            self._run(lambda: None)

        def do_POST(self) -> None:
            """opens or closes pairing, or disconnects a phone."""
            pairing = PAIRING_ROUTE.match(self.path)
            if pairing:
                self._run(lambda: bluez.set_pairing(pairing["action"] == "start"))
                return
            disconnect = DISCONNECT_ROUTE.match(self.path)
            if disconnect:
                self._run(lambda: bluez.disconnect(disconnect["mac"]))
                return
            self._send_json(404, {"error": f"unknown route {self.path}, try POST /pairing/start"})

        def do_DELETE(self) -> None:
            """forgets a phone."""
            device = DEVICE_ROUTE.match(self.path)
            if not device:
                self._send_json(404, {"error": f"unknown route {self.path}, try DELETE /devices/<mac>"})
                return
            self._run(lambda: bluez.forget(device["mac"]))

        def log_message(self, format: str, *args) -> None:
            """silences per-request logs, the admin page polls /status."""

    return Handler


def main() -> None:
    """registers with bluez, serves the api in a thread, and runs the dbus loop for the agent."""
    dbus.mainloop.glib.threads_init()
    dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
    bus = dbus.SystemBus()
    bluez = BlueZ(bus)
    PairingAgent(bus, bluez)
    bus.watch_name_owner(BLUEZ, lambda owner: owner and register_agent(bus, bluez))

    server = ThreadingHTTPServer((LISTEN_HOST, LISTEN_PORT), make_handler(bluez))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    log.info("api on port %d", LISTEN_PORT)
    GLib.MainLoop().run()


if __name__ == "__main__":
    main()

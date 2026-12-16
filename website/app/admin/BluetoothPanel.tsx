"use client";

import { Badge, Button, Card } from "./ui";
import { useBluetooth, type BluetoothDevice } from "./useBluetooth";

/**
 * Pairing phones with the big speakers, so they play music on them like a bluetooth speaker.
 * House clips turn the music down while they play. See pi/docs/services/bt-speaker.md.
 */

type Act = (method: string, path: string, failure: string) => Promise<void>;

/**
 * One paired phone, with ways to kick it off or forget it.
 * @param props.device - The phone.
 * @param props.act - Runs a bluetooth action.
 */
function DeviceRow({ device, act }: { device: BluetoothDevice; act: Act }) {
  const base = `/bluetooth/devices/${device.address}`;
  return (
    <Card className="flex items-center gap-2 px-3 py-2">
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{device.name}</span>
      {device.connected && <Badge tone="green">connected</Badge>}
      {device.connected && (
        <Button size="sm" onClick={() => act("POST", `${base}/disconnect`, `couldn't disconnect ${device.name}`)}>
          Disconnect
        </Button>
      )}
      <Button size="sm" variant="quiet" onClick={() => act("DELETE", base, `couldn't forget ${device.name}`)}>
        Forget
      </Button>
    </Card>
  );
}

export default function BluetoothPanel() {
  const { status, error, act } = useBluetooth();
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Bluetooth</h2>
      {status &&
        (status.pairing ? (
          <>
            <Card className="p-3 text-sm text-slate-200">
              Pairing for {status.pairing_left_s} s: on your phone, pick <b>{status.name}</b> in Bluetooth settings.
            </Card>
            <Button onClick={() => act("DELETE", "/bluetooth/pairing", "couldn't stop pairing")}>Stop pairing</Button>
          </>
        ) : (
          <Button variant="primary" className="min-h-12" onClick={() => act("POST", "/bluetooth/pairing", "couldn't start pairing")}>
            Pair a phone
          </Button>
        ))}
      {status?.devices.map((device) => <DeviceRow key={device.address} device={device} act={act} />)}
      {status && status.devices.length === 0 && <p className="text-sm text-slate-500">No phones paired yet.</p>}
      {!status && !error && <p className="text-sm text-slate-500">Checking on bluetooth...</p>}
      {error && (
        <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}

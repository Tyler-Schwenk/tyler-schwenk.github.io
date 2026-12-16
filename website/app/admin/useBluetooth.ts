"use client";

import { useCallback, useState } from "react";
import { usePoll } from "@/lib/usePoll";
import { adminRequest, errorMessage, useAdminFetch } from "./adminApi";

/** A phone paired with the speakers. */
export interface BluetoothDevice {
  address: string;
  name: string;
  connected: boolean;
}

/** What the /bluetooth endpoints answer (see pi/docs/api.md). */
export interface BluetoothStatus {
  name: string;
  pairing: boolean;
  pairing_left_s: number;
  devices: BluetoothDevice[];
}

// quick enough to see a phone show up right after pairing
const STATUS_POLL_MS = 3_000;

/**
 * Follows the speakers' bluetooth and changes it.
 * @returns The status, the last error, and an action runner that updates the status from its answer.
 */
export function useBluetooth() {
  const adminFetch = useAdminFetch();
  const [actionError, setActionError] = useState<string | null>(null);
  const fetchStatus = useCallback(async () => {
    const status = await adminRequest<BluetoothStatus>(adminFetch, "/bluetooth/status", "couldn't get the bluetooth status");
    if (!status) throw new Error("couldn't get the bluetooth status: the backend sent back nothing");
    return status;
  }, [adminFetch]);
  const { data, error, setData } = usePoll(fetchStatus, STATUS_POLL_MS);

  const act = useCallback(
    async (method: string, path: string, failure: string) => {
      try {
        const status = await adminRequest<BluetoothStatus>(adminFetch, path, failure, { method });
        if (status) setData(() => status);
        setActionError(null);
      } catch (err) {
        setActionError(errorMessage(err));
      }
    },
    [adminFetch, setData]
  );

  return { status: data, error: actionError ?? error, act };
}

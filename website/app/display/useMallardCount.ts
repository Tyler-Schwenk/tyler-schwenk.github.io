"use client";

import { useCallback, useSyncExternalStore } from "react";
import { abortableDelay } from "@/lib/abortableDelay";
import { fetchMallardState, type MallardCelebration, type MallardState } from "./mallardApi";
import { celebrationCountAt, nextQuackAtMs } from "./mallardCelebration";
import { useStillBefore } from "./useStillBefore";

/**
 * The mallard count, live. One long-poll per page, shared by everything that
 * reads it (the mallard panel and the display's takeover), and running only
 * while something does. Each answer also measures how far the backend's clock
 * is from ours, so celebrations line up with the quacks the backend plays.
 */

// after a failed request, wait this long before asking again
const RETRY_DELAY_MS = 5_000;
// a backend too old to long-poll answers straight away; ask at the old pace instead of spinning
const NO_LONG_POLL_DELAY_MS = 60_000;

/** The latest state, and how far ahead the backend's clock is of ours (ms). */
export type MallardSnapshot = { state: MallardState; offsetMs: number };

let snapshot: MallardSnapshot | null = null;
const listeners = new Set<() => void>();
let stopPolling: (() => void) | null = null;

/**
 * Long-polls the count until aborted, publishing each answer.
 * @param signal - Stops the loop.
 */
async function pollLoop(signal: AbortSignal): Promise<void> {
  let version = -1;
  while (!signal.aborted) {
    try {
      const state = await fetchMallardState(version, signal);
      snapshot = { state, offsetMs: state.now_ms - Date.now() };
      listeners.forEach((listener) => listener());
      if (typeof state.version !== "number") {
        await abortableDelay(NO_LONG_POLL_DELAY_MS, signal);
        continue;
      }
      version = state.version;
    } catch {
      // a blip keeps the last count on screen; the error's the network's, nothing to show
      await abortableDelay(RETRY_DELAY_MS, signal);
    }
  }
}

/**
 * useSyncExternalStore subscription: the first listener starts the long-poll, the last one stops it.
 * @param listener - Called on every new answer.
 * @returns Unsubscribe.
 */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!stopPolling) {
    const abort = new AbortController();
    pollLoop(abort.signal);
    stopPolling = () => abort.abort();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && stopPolling) {
      stopPolling();
      stopPolling = null;
    }
  };
}

const readSnapshot = () => snapshot;
const readNothingOnServer = () => null;

/**
 * The latest mallard count and celebration.
 * @returns The snapshot, null until the first answer.
 */
export function useMallardSnapshot(): MallardSnapshot | null {
  return useSyncExternalStore(subscribe, readSnapshot, readNothingOnServer);
}

/**
 * A backend-clock time on our clock.
 * @param backendMs - Epoch ms on the backend's clock.
 * @param offsetMs - How far ahead the backend's clock is.
 * @returns Epoch ms on ours.
 */
function toLocalMs(backendMs: number, offsetMs: number): number {
  return backendMs - offsetMs;
}

/**
 * The celebration that should have the screens right now, re-rendering when it ends.
 * @returns It, or null when there isn't one.
 */
export function useMallardTakeover(): MallardCelebration | null {
  const current = useMallardSnapshot();
  const celebration = current?.state.celebration ?? null;
  const endLocalMs = current && celebration ? toLocalMs(celebration.end_ms, current.offsetMs) : null;
  const stillOn = useStillBefore(endLocalMs);
  return stillOn ? celebration : null;
}

/** What the mallard panel shows. */
export type MallardDisplay = {
  /** The number on screen, null until it's known. */
  count: number | null;
  /** New mallards being celebrated right now, 0 otherwise. */
  newMallards: number;
};

/**
 * The number on screen during a celebration, re-rendering on each quack.
 * @param celebration - The current or last celebration, if any.
 * @param offsetMs - How far ahead the backend's clock is.
 * @returns Where it's ticked to, or null without a celebration.
 */
function useCelebrationCount(celebration: MallardCelebration | null, offsetMs: number): number | null {
  const subscribeToQuacks = useCallback(
    (onQuack: () => void) => {
      if (!celebration) return () => {};
      let timer: ReturnType<typeof setTimeout> | undefined;
      const arm = () => {
        const nextMs = nextQuackAtMs(celebration, Date.now() + offsetMs);
        if (nextMs === null) return;
        timer = setTimeout(() => {
          onQuack();
          arm();
        }, Math.max(0, toLocalMs(nextMs, offsetMs) - Date.now()));
      };
      arm();
      return () => clearTimeout(timer);
    },
    [celebration, offsetMs]
  );
  const read = useCallback(
    () => (celebration ? celebrationCountAt(celebration, Date.now() + offsetMs) : null),
    [celebration, offsetMs]
  );
  return useSyncExternalStore(subscribeToQuacks, read, readNothingOnServer);
}

/**
 * The number to show, ticking up a step per quack while a celebration's on.
 * @returns The count and how many new mallards are being celebrated.
 */
export function useMallardDisplay(): MallardDisplay {
  const current = useMallardSnapshot();
  const celebration = current?.state.celebration ?? null;
  const offsetMs = current?.offsetMs ?? 0;
  const endLocalMs = celebration ? toLocalMs(celebration.end_ms, offsetMs) : null;
  const celebrating = useStillBefore(endLocalMs);
  const ticked = useCelebrationCount(celebrating ? celebration : null, offsetMs);

  if (!current) return { count: null, newMallards: 0 };
  if (!celebration || ticked === null) return { count: current.state.count, newMallards: 0 };
  return { count: ticked, newMallards: celebration.to_count - celebration.from_count };
}

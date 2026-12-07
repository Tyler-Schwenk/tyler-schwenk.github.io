import { API_BASE } from "@/lib/api";
import { fetchJson } from "@/lib/http";

/**
 * client for the backend's mallard count. the backend polls the real counter
 * (api.traderoutes.cards, which browsers can't read) and, every time it goes
 * up, quacks on the big speakers and announces a celebration here
 * (pi/docs/services/mallard-quacks.md).
 */

const MALLARD_COUNT_URL = `${API_BASE}/mallard-count`;

/**
 * the count went up. the screen ticks from from_count to to_count, one step
 * per quack, quack i at start_ms + i * quack_interval_ms, and shows the
 * mallards until end_ms. all times are epoch ms on the backend's clock.
 */
export type MallardCelebration = {
  id: number;
  from_count: number;
  to_count: number;
  quacks: number;
  start_ms: number;
  quack_interval_ms: number;
  end_ms: number;
};

/** the count and its current (or last) celebration. */
export type MallardState = {
  /** changes whenever the count or the celebration does. */
  version: number;
  /** the backend's clock when it answered, to line celebrations up against. */
  now_ms: number;
  /** null until the backend's read the counter once. */
  count: number | null;
  celebration: MallardCelebration | null;
};

/**
 * the latest mallard count. with `after`, the backend holds the request (up
 * to 25 s) until there's something newer than that version.
 * @param {number} after - the version already seen, -1 for none.
 * @param {AbortSignal} signal - cuts the wait short.
 * @returns {Promise<MallardState>} the state.
 * @throws {ApiError} if the pi can't be reached or answers with an error.
 */
export function fetchMallardState(after: number, signal: AbortSignal): Promise<MallardState> {
  return fetchJson<MallardState>(`${MALLARD_COUNT_URL}?after=${after}`, { signal }, "couldn't read the mallard count");
}

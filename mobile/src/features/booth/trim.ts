// the backend's MIN_SET_DURATION_S: it won't cut a set shorter than this
export const MIN_KEPT_S = 120;
const TENTHS_PER_S = 10;

export type Edge = "start" | "end";
export type Kept = { startS: number; endS: number };

/** moves one end of what's kept, stopping at the set's own ends and short of cutting too much. */
export function moveEdge(kept: Kept, edge: Edge, toS: number, durationS: number): Kept {
  if (edge === "start") return { ...kept, startS: Math.max(0, Math.min(toS, kept.endS - MIN_KEPT_S)) };
  return { ...kept, endS: Math.min(durationS, Math.max(toS, kept.startS + MIN_KEPT_S)) };
}

/** a time as the backend takes it, to a tenth of a second. */
export function toTenths(seconds: number): number {
  return Math.round(seconds * TENTHS_PER_S) / TENTHS_PER_S;
}

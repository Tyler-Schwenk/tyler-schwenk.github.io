"use client";

import { useAgentLongPoll } from "./kioskControl";
import { useStillBefore } from "./useStillBefore";
import { SURFCAM_AGENT_URL } from "./surfCams";

/**
 * Trash night: fart-pi's trash reminder knows when it's trash time, and the
 * surfcam agent on the kiosk relays that here (pi/services/surfcam-agent/trash_alert.py).
 * While it's trash time the display drops everything for the trash alert, and
 * once someone confirms (any key on the kiosk keyboard, or fart-pi's own
 * button) it shows the happy cormorant until the agent's thanks_until_ms, then
 * goes back to whatever it was doing.
 */

/** The agent's trash status, as served by GET /trash. */
interface TrashStatus {
  version: number;
  alert: boolean;
  /** When the thanks screen ends (epoch ms), or null when it isn't up. */
  thanks_until_ms: number | null;
}

/** What the display should show instead of its rotation, if anything. */
export type TrashTakeover = { kind: "alert" } | { kind: "thanks"; untilMs: number };

const TRASH_STATUS_PATH = "/trash";
const TRASH_DONE_PATH = "/trash/done";

/**
 * Whether trash night is taking over the display right now. The thanks screen
 * wins over the alert. Always null away from the kiosk (there's no agent).
 * @returns The takeover, or null for the normal display.
 */
export function useTrashTakeover(): TrashTakeover | null {
  const status = useAgentLongPoll<TrashStatus>(TRASH_STATUS_PATH);
  const thanksUntilMs = status?.thanks_until_ms ?? null;
  const thanksUp = useStillBefore(thanksUntilMs);
  if (thanksUp && thanksUntilMs !== null) return { kind: "thanks", untilMs: thanksUntilMs };
  if (status?.alert) return { kind: "alert" };
  return null;
}

/**
 * Tells the agent the trash is out, which has fart-pi play its thanks. The new
 * status comes back through useTrashTakeover's long-poll, so nothing's returned.
 */
export function confirmTrash(): void {
  fetch(`${SURFCAM_AGENT_URL}${TRASH_DONE_PATH}`, { method: "POST" }).catch((err) => {
    // a missed confirm leaves the alert up, so another key press just tries again
    console.warn(`display: couldn't confirm the trash with the surfcam agent: ${err}`);
  });
}

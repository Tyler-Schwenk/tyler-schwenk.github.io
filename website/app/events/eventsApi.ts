import { API_BASE } from "@/lib/api";
import { submitRequest } from "@/lib/http";

/**
 * client for the backend's event RSVP endpoint (see pi/docs/api.md).
 */

/** how the guest wants to be reached. */
export type RsvpContactType = "phone" | "email";

/** what the RSVP form sends. */
export interface NewRsvp {
  event_slug: string;
  name: string | null;
  contact_type: RsvpContactType;
  contact_value: string;
  friends_count: number;
  wants_address: boolean;
  wants_reminder: boolean;
}

/**
 * sends an RSVP.
 *
 * @param {NewRsvp} rsvp - the form's fields.
 * @returns {Promise<void>} resolves once the RSVP is stored.
 * @throws {ApiError} with a message fit to show under the form.
 */
export async function submitRsvp(rsvp: NewRsvp): Promise<void> {
  await submitRequest(
    `${API_BASE}/events/rsvp`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rsvp) },
    {
      unreachable: "couldn't reach the server - check your connection and try again",
      rateLimited: "too many submissions from your network - give it a minute and try again",
      fallback: "something went wrong - try again in a moment",
    }
  );
}

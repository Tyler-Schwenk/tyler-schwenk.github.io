import type { DjGuestMe, DjSetupHandStep } from "@/app/opium-den/djApi";

/** one item on the booth's setup checklist: the ones ticked by hand, and the ones the booth can see for itself. */
export type DjSetupItemId = DjSetupHandStep | "page" | "settings" | "play";

/** a setup item as it stands for one dj. */
export type DjSetupItem = {
  id: DjSetupItemId;
  title: string;
  done: boolean;
  /** what has to happen before it opens, null when it's open. */
  lockedUntil: string | null;
  /** the step they tick themselves, null when the booth ticks it. */
  handStep: DjSetupHandStep | null;
  optional?: boolean;
};

const UNTIL_APPROVED = "once Tyler lets you in";
const UNTIL_CONNECTED = "once butt connects";

/**
 * the setup checklist for a dj. butt connecting proves tailscale, the invite and butt's
 * settings all work, and having played proves everything, so those tick the steps before
 * them whether or not they were ticked by hand.
 *
 * @param {DjGuestMe} me - the dj.
 * @param {boolean} played - whether they've a set of their own or are on air.
 * @returns {DjSetupItem[]} the items, in order.
 */
export function djSetupItems(me: DjGuestMe, played: boolean): DjSetupItem[] {
  const connected = played || me.first_connected_at !== null;
  const ticked = (step: DjSetupHandStep) => me.setup_done.includes(step);
  const untilApproved = me.is_waiting ? UNTIL_APPROVED : null;

  return [
    { id: "page", title: "Fill in your page", done: me.photo_id !== null || Boolean(me.bio), lockedUntil: null, handStep: null, optional: true },
    { id: "tailscale", title: "Install Tailscale", done: connected || ticked("tailscale"), lockedUntil: null, handStep: "tailscale" },
    { id: "sound", title: "Get your sound into butt", done: played || ticked("sound"), lockedUntil: null, handStep: "sound" },
    { id: "invite", title: "Accept the Tailscale invite", done: connected || ticked("invite"), lockedUntil: untilApproved, handStep: "invite" },
    { id: "settings", title: "Put your settings in butt", done: connected, lockedUntil: untilApproved, handStep: null },
    { id: "play", title: "Play your first set", done: played, lockedUntil: connected ? null : UNTIL_CONNECTED, handStep: null },
  ];
}

/**
 * the item to open next: the first that's neither done nor locked, required ones before
 * optional ones.
 *
 * @param {DjSetupItem[]} items - the checklist.
 * @returns {DjSetupItemId | null} its id, or null when there's nothing to do right now.
 */
export function nextDjSetupItem(items: DjSetupItem[]): DjSetupItemId | null {
  const open = items.filter((item) => !item.done && item.lockedUntil === null);
  return (open.find((item) => !item.optional) ?? open[0])?.id ?? null;
}

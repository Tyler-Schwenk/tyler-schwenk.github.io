import { describe, expect, it } from "vitest";
import type { DjGuestMe } from "@/app/opium-den/djApi";
import { djSetupItems, nextDjSetupItem, type DjSetupItem } from "./djSetup";

const APPROVED: DjGuestMe = {
  id: 1,
  name: "Tracepoint",
  handle: "tracepoint",
  bio: null,
  photo_id: null,
  username: "tracepoint",
  mount: "tracepoint",
  email: null,
  links: [],
  stream_password: "abc",
  is_admin_dj: false,
  is_waiting: false,
  tailscale_invite_url: "https://example.com/invite",
  setup_done: [],
  first_connected_at: null,
  photo_key: null,
};
const WAITING: DjGuestMe = { ...APPROVED, is_waiting: true, stream_password: null, tailscale_invite_url: null };

const ids = (items: DjSetupItem[], keep: (item: DjSetupItem) => boolean) => items.filter(keep).map((item) => item.id);

describe("djSetupItems", () => {
  it("keeps the invite, settings and playing locked while they're waiting", () => {
    const items = djSetupItems(WAITING, false);
    expect(ids(items, (item) => item.lockedUntil !== null)).toEqual(["invite", "settings", "play"]);
  });

  it("opens the invite and settings once approved, and playing once butt's connected", () => {
    expect(ids(djSetupItems(APPROVED, false), (item) => item.lockedUntil !== null)).toEqual(["play"]);
    const connected = djSetupItems({ ...APPROVED, first_connected_at: "2026-12-02T08:00:00" }, false);
    expect(ids(connected, (item) => item.lockedUntil !== null)).toEqual([]);
    expect(ids(connected, (item) => item.done)).toEqual(["tailscale", "invite", "settings"]);
  });

  it("counts everything but their page as done once they've played, from before ticks were kept too", () => {
    expect(ids(djSetupItems(APPROVED, true), (item) => !item.done)).toEqual(["page"]);
  });
});

describe("nextDjSetupItem", () => {
  it("skips the optional page and locked steps", () => {
    expect(nextDjSetupItem(djSetupItems(WAITING, false))).toBe("tailscale");
    const ticked = djSetupItems({ ...WAITING, setup_done: ["tailscale", "sound"] }, false);
    expect(nextDjSetupItem(ticked)).toBe("page");
  });

  it("is null when there's nothing left to do", () => {
    expect(nextDjSetupItem(djSetupItems({ ...APPROVED, bio: "deep cuts" }, true))).toBeNull();
  });
});

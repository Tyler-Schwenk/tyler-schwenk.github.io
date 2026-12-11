import { describe, expect, it } from "vitest";
import {
  INITIAL_CONTROL_STATE,
  applyControlEvent,
  replayControl,
  rotationSlotIdAt,
  wrapIndex,
  type ControlConfig,
} from "./kioskControl";

const INTERVAL_MS = 1000;
const FROZEN_AT_MS = 5000;
const CAM_ROTATION_START_MS = 7000;

const CONFIG: ControlConfig = {
  intervalMs: INTERVAL_MS,
  slotIds: ["photos", "cam", "monitor"],
  camSlotIds: ["cam"],
  shortcuts: [
    { key: "1", label: "photos", action: { kind: "hold-photo" } },
    { key: "2", label: "monitor", action: { kind: "hold-slot", slotId: "monitor" } },
    { key: "3", label: "cams", action: { kind: "cam-rotation" } },
    { key: "4", label: "bpm", action: { kind: "bpm" } },
  ],
  bpmViewCount: 3,
  bpmPresetViews: [1],
  bpmDancersView: 2,
};

const press = (key: string, atMs = 0) => ({ key, at_ms: atMs });

describe("wrapIndex", () => {
  it("wraps past the end and below zero", () => {
    expect(wrapIndex(5, 3)).toBe(2);
    expect(wrapIndex(-1, 3)).toBe(2);
    expect(wrapIndex(0, 3)).toBe(0);
  });
});

describe("rotationSlotIdAt", () => {
  it("moves one slot per interval on the wall clock", () => {
    expect(rotationSlotIdAt(INITIAL_CONTROL_STATE, CONFIG, 0)).toBe("photos");
    expect(rotationSlotIdAt(INITIAL_CONTROL_STATE, CONFIG, INTERVAL_MS)).toBe("cam");
    expect(rotationSlotIdAt(INITIAL_CONTROL_STATE, CONFIG, 3 * INTERVAL_MS)).toBe("photos");
  });
});

describe("applyControlEvent", () => {
  it("toggles the menu with tab", () => {
    const opened = applyControlEvent(INITIAL_CONTROL_STATE, press("tab"), CONFIG);
    expect(opened.menuOpen).toBe(true);
    expect(applyControlEvent(opened, press("tab"), CONFIG).menuOpen).toBe(false);
  });

  it("ignores keys it doesn't know", () => {
    expect(applyControlEvent(INITIAL_CONTROL_STATE, press("x"), CONFIG)).toBe(INITIAL_CONTROL_STATE);
  });

  it("holds a slot from its shortcut, and escape goes back to the rotation", () => {
    const held = applyControlEvent(INITIAL_CONTROL_STATE, press("2"), CONFIG);
    expect(held.mode).toEqual({ kind: "hold-slot", slotId: "monitor" });
    expect(applyControlEvent(held, press("escape"), CONFIG)).toBe(INITIAL_CONTROL_STATE);
  });

  it("steps to the next slot from where the rotation was, then holds it", () => {
    // at 0 ms the rotation is on photos, so next lands on cam
    const next = applyControlEvent(INITIAL_CONTROL_STATE, press("next", 0), CONFIG);
    expect(next.mode).toEqual({ kind: "hold-slot", slotId: "cam" });
    const back = applyControlEvent(next, press("prev", 0), CONFIG);
    expect(back.mode).toEqual({ kind: "hold-slot", slotId: "photos" });
  });

  it("freezes photos at the press time and steps them", () => {
    const frozen = applyControlEvent(INITIAL_CONTROL_STATE, press("1", FROZEN_AT_MS), CONFIG);
    expect(frozen.mode).toEqual({ kind: "hold-photo", frozenAtMs: FROZEN_AT_MS, photoStep: 0 });
    const stepped = applyControlEvent(frozen, press("next", FROZEN_AT_MS + INTERVAL_MS), CONFIG);
    expect(stepped.mode).toEqual({ kind: "hold-photo", frozenAtMs: FROZEN_AT_MS, photoStep: 1 });
  });

  it("starts the cam rotation on the first cam from the press", () => {
    const cams = applyControlEvent(INITIAL_CONTROL_STATE, press("3", CAM_ROTATION_START_MS), CONFIG);
    expect(cams.mode.kind).toBe("cam-rotation");
    expect(rotationSlotIdAt(cams, CONFIG, CAM_ROTATION_START_MS)).toBe("cam");
  });

  it("holds a bpm view from its digit, and ignores a digit past the last view", () => {
    const bpm = applyControlEvent(INITIAL_CONTROL_STATE, press("4"), CONFIG);
    expect(bpm.mode.kind).toBe("bpm");
    const held = applyControlEvent(bpm, press("2"), CONFIG);
    expect(held.mode.kind === "bpm" && held.mode.heldView).toBe(1);
    expect(applyControlEvent(held, press("9"), CONFIG)).toBe(held);
  });

  it("jumps to a preset by entering bpm mode on the first preset view", () => {
    const jumped = applyControlEvent(INITIAL_CONTROL_STATE, press("preset-12"), CONFIG);
    expect(jumped.mode.kind).toBe("bpm");
    if (jumped.mode.kind !== "bpm") return;
    expect(jumped.mode.heldView).toBe(1);
    expect(jumped.mode.preset).toMatchObject({ held: true, jump: 12, jumps: 1 });
  });

  it("holds the cat by entering bpm mode on the dancers view", () => {
    const held = applyControlEvent(INITIAL_CONTROL_STATE, press("dancers-cat"), CONFIG);
    expect(held.mode).toMatchObject({ kind: "bpm", heldView: 2, catHeld: true });
    expect(applyControlEvent(held, press("dancers-auto"), CONFIG).mode).toMatchObject({ heldView: 2, catHeld: false });
  });

  it("puts the dancers on the bottom screen for the cat only if neither screen has them", () => {
    const bpm = applyControlEvent(INITIAL_CONTROL_STATE, press("4"), CONFIG);
    const topDancers = applyControlEvent(bpm, press("top-3"), CONFIG);
    expect(applyControlEvent(topDancers, press("dancers-cat"), CONFIG).mode).toMatchObject({ heldView: null, catHeld: true });
    expect(applyControlEvent(bpm, press("dancers-cat"), CONFIG).mode).toMatchObject({ heldView: 2, catHeld: true });
  });

  it("keeps the cat when bpm mode cycles again, and drops it leaving bpm mode", () => {
    const held = applyControlEvent(INITIAL_CONTROL_STATE, press("dancers-cat"), CONFIG);
    expect(applyControlEvent(held, press("backspace"), CONFIG).mode).toMatchObject({ heldView: null, catHeld: true });
    expect(applyControlEvent(INITIAL_CONTROL_STATE, press("dancers-auto"), CONFIG)).toBe(INITIAL_CONTROL_STATE);
  });

  it("does nothing for a preset key when no view has presets", () => {
    const noPresets = { ...CONFIG, bpmPresetViews: [] };
    expect(applyControlEvent(INITIAL_CONTROL_STATE, press("preset-1"), noPresets)).toBe(INITIAL_CONTROL_STATE);
  });
});

describe("replayControl", () => {
  it("is the standard display with no log", () => {
    expect(replayControl(null, CONFIG)).toBe(INITIAL_CONTROL_STATE);
  });

  it("replays presses in order", () => {
    const log = { session_ms: 0, version: 1, events: [press("2", 1), press("escape", 2), press("2", 3)] };
    expect(replayControl(log, CONFIG).mode).toEqual({ kind: "hold-slot", slotId: "monitor" });
  });
});

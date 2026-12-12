import { describe, expect, it } from "vitest";
import { baseRate, clipBeatCount, clipBeatsPerLiveBeat, clipTimeAt, syncStep } from "./dancerSync";

const CLIP = { bpm: 100, first_beat_s: 0.3 };

describe("clipBeatsPerLiveBeat", () => {
  it("plays a beat a beat when the tempos are close", () => {
    expect(clipBeatsPerLiveBeat(CLIP, 120)).toBe(1);
  });

  it("gives a slow clip every other beat of fast music", () => {
    expect(clipBeatsPerLiveBeat({ bpm: 79, first_beat_s: 0 }, 128)).toBe(0.5);
  });

  it("gives a fast clip two beats per beat of slow music", () => {
    expect(clipBeatsPerLiveBeat({ bpm: 160, first_beat_s: 0 }, 70)).toBe(2);
  });
});

describe("clipBeatCount", () => {
  it("counts whole beats from the first beat to the end", () => {
    // 6 s after the first beat at 0.6 s a beat
    expect(clipBeatCount(CLIP, 6.3)).toBe(10);
    expect(clipBeatCount(CLIP, 6.2)).toBe(9);
  });
});

describe("clipTimeAt", () => {
  it("starts on the first beat", () => {
    expect(clipTimeAt(CLIP, 1, 0, 10)).toBeCloseTo(0.3);
  });

  it("moves a clip beat per live beat, at the clip's own spacing", () => {
    expect(clipTimeAt(CLIP, 1, 2.5, 10)).toBeCloseTo(0.3 + 2.5 * 0.6);
  });

  it("goes round again past the last whole beat", () => {
    expect(clipTimeAt(CLIP, 2, 6, 10)).toBeCloseTo(0.3 + 2 * 0.6);
  });
});

describe("baseRate", () => {
  it("speeds the clip up by the ratio of the tempos", () => {
    expect(baseRate(CLIP, 1, 120)).toBeCloseTo(1.2);
    expect(baseRate(CLIP, 0.5, 120)).toBeCloseTo(0.6);
  });
});

describe("syncStep", () => {
  it("plays at the base rate when on the beat", () => {
    expect(syncStep(1.2, 5, 5)).toEqual({ rate: 1.2, seekS: null });
  });

  it("speeds up to catch a clip that's a little behind", () => {
    const step = syncStep(1.2, 5.1, 5);
    expect(step.seekS).toBeNull();
    expect(step.rate).toBeGreaterThan(1.2);
  });

  it("slows down for a clip a little ahead", () => {
    expect(syncStep(1.2, 4.9, 5).rate).toBeLessThan(1.2);
  });

  it("seeks when it's too far off to catch up", () => {
    expect(syncStep(1.2, 1, 5)).toEqual({ rate: 1.2, seekS: 1 });
  });
});

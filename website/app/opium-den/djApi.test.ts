import { describe, expect, it } from "vitest";
import { djByline, djsOn, isDjOn, type DjGuest } from "./djApi";

/** a made-up dj. */
function dj(id: number, name: string): DjGuest {
  return { id, name, handle: name.toLowerCase(), bio: null, photo_id: null };
}

const TYLER = dj(1, "Tyler");
const TRACEPOINT = dj(2, "Tracepoint");

describe("who played a set", () => {
  it("names its own dj first, then the ones added", () => {
    const set = { dj: TYLER, co_djs: [TRACEPOINT] };
    expect(djsOn(set)).toEqual([TYLER, TRACEPOINT]);
    expect(djByline(set)).toBe("Tyler b2b Tracepoint");
  });

  it("is just its dj on their own, or from a backend that leaves co_djs out", () => {
    expect(djByline({ dj: TYLER, co_djs: [] })).toBe("Tyler");
    expect(djByline({ dj: TYLER })).toBe("Tyler");
  });

  it("has no byline without a dj", () => {
    expect(djByline({ dj: null })).toBeNull();
  });

  it("counts an added dj as on it", () => {
    const set = { dj: TYLER, co_djs: [TRACEPOINT] };
    expect(isDjOn(set, TRACEPOINT.id)).toBe(true);
    expect(isDjOn(set, 3)).toBe(false);
  });
});

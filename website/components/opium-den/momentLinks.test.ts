import { describe, expect, it } from "vitest";
import { formatMoment, momentUrl, parseMoment } from "./momentLinks";

describe("moment links", () => {
  it("reads hours, minutes and plain seconds", () => {
    expect(parseMoment("1:23:45")).toBe(5025);
    expect(parseMoment("23:45")).toBe(1425);
    expect(parseMoment("5025")).toBe(5025);
    expect(parseMoment("90s")).toBe(90);
  });

  it("ignores what isn't a time", () => {
    expect(parseMoment(null)).toBeNull();
    expect(parseMoment("soon")).toBeNull();
    expect(parseMoment("1:2:3:4")).toBeNull();
  });

  it("writes a time back the same way", () => {
    expect(formatMoment(5025)).toBe("1:23:45");
    expect(formatMoment(65.9)).toBe("1:05");
    expect(parseMoment(formatMoment(4000))).toBe(4000);
  });
});

describe("momentUrl", () => {
  it("adds the moment to the set's link", () => {
    expect(momentUrl("https://x.com", "/opium-den/live/set?id=3", 5025)).toBe("https://x.com/opium-den/live/set?id=3&t=1:23:45");
    expect(momentUrl("https://x.com", "/opium-den/live/set?id=3", 0.4)).toBe("https://x.com/opium-den/live/set?id=3");
  });
});

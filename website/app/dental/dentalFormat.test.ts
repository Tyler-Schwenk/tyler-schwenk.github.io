import { describe, expect, it } from "vitest";
import type { DentalRecord, DentalVisit } from "./dentalApi";
import {
  buildTimeline,
  formatDentalDate,
  groupRecords,
  imagingRecords,
  imagingTeeth,
  readShareToken,
  shareLink,
  withoutPrivate,
} from "./dentalFormat";

/** a record with sensible defaults. */
function record(overrides: Partial<DentalRecord>): DentalRecord {
  return {
    id: "r",
    file: "r.pdf",
    title: "Record",
    category: "report",
    date: null,
    provider: null,
    teeth: [],
    notes: null,
    private: false,
    ...overrides,
  };
}

/** a visit with sensible defaults. */
function visit(overrides: Partial<DentalVisit>): DentalVisit {
  return {
    date: "2025-11-05",
    provider: "p",
    kind: "exam",
    title: "Visit",
    summary: "",
    clinical_notes: null,
    teeth: [],
    records: [],
    ...overrides,
  };
}

const VISITS = [
  visit({ date: "2025-11-19", kind: "procedure", title: "surgery" }),
  visit({ date: "2025-11-05", kind: "exam", title: "exam" }),
  visit({ date: "2025-12-09", kind: "follow-up", title: "check" }),
];

const RECORDS = [
  record({ id: "xray-after", category: "imaging", date: "2025-11-19", teeth: ["30", "31"], file: "after.jpg" }),
  record({ id: "xray-before", category: "imaging", date: "2025-11-05", teeth: ["31"], file: "before.jpg" }),
  record({ id: "front", category: "imaging", date: "2025-11-05", teeth: ["24"], file: "front.jpg" }),
  record({ id: "undated-image", category: "imaging", teeth: ["8"] }),
  record({ id: "report", title: "New patient report", date: "2025-11-05", notes: "lesion near uvula" }),
  record({ id: "claim", category: "insurance", title: "Claim" }),
];

describe("formatDentalDate", () => {
  it("reads the date without shifting it a day", () => {
    expect(formatDentalDate("2025-11-05")).toBe("Nov 5, 2025");
  });

  it("says undated for null", () => {
    expect(formatDentalDate(null)).toBe("Undated");
  });
});

describe("buildTimeline", () => {
  it("puts visits in date order", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: [], showImaging: false, newestFirst: false });
    expect(rows.map((row) => row.date)).toEqual(["2025-11-05", "2025-11-19", "2025-12-09"]);
  });

  it("filters by kind", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: ["procedure"], showImaging: false, newestFirst: false });
    expect(rows).toHaveLength(1);
  });

  it("mixes dated imaging in after the same day's visit", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: [], showImaging: true, newestFirst: false });
    expect(rows.map((row) => row.type)).toEqual(["visit", "image", "image", "visit", "image", "visit"]);
  });

  it("reverses for newest first", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: [], showImaging: false, newestFirst: true });
    expect(rows[0].date).toBe("2025-12-09");
  });
});

describe("imaging", () => {
  it("lists dated images oldest first, optionally for one tooth", () => {
    expect(imagingRecords(RECORDS).map((r) => r.id)).toEqual(["xray-before", "front", "xray-after"]);
    expect(imagingRecords(RECORDS, "31").map((r) => r.id)).toEqual(["xray-before", "xray-after"]);
  });

  it("lists the teeth in number order", () => {
    expect(imagingTeeth(RECORDS)).toEqual(["24", "30", "31"]);
  });
});

describe("groupRecords", () => {
  it("groups by category and searches notes and teeth", () => {
    expect(groupRecords(RECORDS, "uvula", null).map((g) => g.category)).toEqual(["report"]);
    expect(groupRecords(RECORDS, "#24", null)[0].records.map((r) => r.id)).toEqual(["front"]);
  });

  it("filters by category and puts undated last", () => {
    const [group] = groupRecords(RECORDS, "", "imaging");
    expect(group.records.map((r) => r.id)).toEqual(["xray-after", "xray-before", "front", "undated-image"]);
  });
});

describe("share links", () => {
  it("round trips a token through the hash", () => {
    const link = shareLink("https://tyler-schwenk.com", "a-b_c");
    expect(link).toBe("https://tyler-schwenk.com/dental#share=a-b_c");
    expect(readShareToken(new URL(link).hash)).toBe("a-b_c");
  });

  it("finds nothing in an empty hash", () => {
    expect(readShareToken("")).toBeNull();
  });
});

describe("withoutPrivate", () => {
  it("drops private records and the visits' links to them", () => {
    const data = {
      patient: { name: "T", dob: null },
      updated: "2026-12-01",
      overview: { summary: "", good_to_know: [], open_items: [] },
      providers: [],
      visits: [visit({ records: ["xray", "reg"] })],
      records: [record({ id: "xray" }), record({ id: "reg", private: true })],
      viewer: { kind: "admin" as const, label: null, expires_at: null },
    };
    const shared = withoutPrivate(data);
    expect(shared.records.map((r) => r.id)).toEqual(["xray"]);
    expect(shared.visits[0].records).toEqual(["xray"]);
    expect(data.records).toHaveLength(2);
  });
});

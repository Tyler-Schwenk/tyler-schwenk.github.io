import { describe, expect, it } from "vitest";
import type { DentalRecord, DentalRecords, DentalVisit } from "./dentalApi";
import {
  buildTimeline,
  formatDentalDate,
  groupRecords,
  imagingRecords,
  imagingTeeth,
  keyRecords,
  readShareToken,
  LOWER_TEETH,
  UPPER_TEETH,
  shareLink,
  toothHistory,
  toothMarks,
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

/** a whole page's worth of records with sensible defaults. */
function records(overrides: Partial<DentalRecords>): DentalRecords {
  return {
    patient: { name: "T", dob: null },
    updated: "2026-12-01",
    overview: { reason: null, summary: "", alerts: [], good_to_know: [], open_items: [], key_dates: [], not_included: [], key_records: [] },
    tooth_status: [],
    providers: [],
    visits: [],
    records: [],
    viewer: { kind: "admin", label: null, expires_at: null },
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
  it("puts visits newest first", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: [], showImaging: false, oldestFirst: false });
    expect(rows.map((row) => row.date)).toEqual(["2025-12-09", "2025-11-19", "2025-11-05"]);
  });

  it("filters by kind", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: ["procedure"], showImaging: false, oldestFirst: false });
    expect(rows).toHaveLength(1);
  });

  it("mixes dated imaging in under the same day's visit", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: [], showImaging: true, oldestFirst: false });
    expect(rows.map((row) => row.type)).toEqual(["visit", "visit", "image", "visit", "image", "image"]);
  });

  it("goes oldest first when asked, visits still above their images", () => {
    const rows = buildTimeline(VISITS, RECORDS, { kinds: [], showImaging: true, oldestFirst: true });
    expect(rows.map((row) => row.type)).toEqual(["visit", "image", "image", "visit", "image", "visit"]);
  });
});

describe("imaging", () => {
  it("lists dated images newest first, optionally for one tooth", () => {
    expect(imagingRecords(RECORDS).map((r) => r.id)).toEqual(["xray-after", "xray-before", "front"]);
    expect(imagingRecords(RECORDS, "31").map((r) => r.id)).toEqual(["xray-after", "xray-before"]);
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

describe("keyRecords", () => {
  it("keeps the overview's order and skips ones that aren't loaded", () => {
    const data = records({ records: RECORDS });
    data.overview.key_records = ["claim", "gone", "report"];
    expect(keyRecords(data).map((r) => r.id)).toEqual(["claim", "report"]);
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
    const data = records({
      visits: [visit({ records: ["xray", "reg"] })],
      records: [record({ id: "xray" }), record({ id: "reg", private: true })],
    });
    const shared = withoutPrivate(data);
    expect(shared.records.map((r) => r.id)).toEqual(["xray"]);
    expect(shared.visits[0].records).toEqual(["xray"]);
    expect(data.records).toHaveLength(2);
  });
});

describe("tooth chart", () => {
  it("lays the arches out like a dentist's chart", () => {
    expect(UPPER_TEETH[0]).toBe("1");
    expect(UPPER_TEETH[15]).toBe("16");
    expect(LOWER_TEETH[0]).toBe("32");
    expect(LOWER_TEETH[15]).toBe("17");
  });

  const data = records({
    tooth_status: [
      { teeth: ["31"], status: "Crown", detail: null, watch: true },
      { teeth: ["22", "23"], status: "Retainer", detail: null, watch: false },
    ],
    visits: [visit({ date: "2026-02-16", teeth: ["31"] }), visit({ date: "2025-09-29", teeth: ["30", "31"] }), visit({ teeth: ["24"] })],
    records: [
      record({ id: "x2", category: "imaging", date: "2026-02-16", teeth: ["31"] }),
      record({ id: "x1", category: "imaging", date: "2025-09-04", teeth: ["31"] }),
      record({ id: "plan", category: "treatment-plan", date: "2025-09-29", teeth: ["30", "31"] }),
      record({ id: "other", category: "imaging", date: "2025-09-04", teeth: ["8"] }),
    ],
  });

  it("gathers one tooth's history, newest first", () => {
    const history = toothHistory(data, "31");
    expect(history.statuses.map((s) => s.status)).toEqual(["Crown"]);
    expect(history.visits.map((v) => v.date)).toEqual(["2026-02-16", "2025-09-29"]);
    expect(history.images.map((r) => r.id)).toEqual(["x2", "x1"]);
    expect(history.files.map((r) => r.id)).toEqual(["plan"]);
  });

  it("marks watched teeth over ones that only have history", () => {
    const marks = toothMarks(data);
    expect(marks.get("31")).toBe("watch");
    expect(marks.get("22")).toBe("history");
    expect(marks.get("8")).toBe("history");
    expect(marks.get("24")).toBe("history");
    expect(marks.has("1")).toBe(false);
  });
});

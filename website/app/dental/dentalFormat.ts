import type { DentalRecord, DentalRecordCategory, DentalRecords, DentalToothStatus, DentalVisit, DentalVisitKind } from "./dentalApi";

/**
 * the dental page's pure logic: reading dates, building the timeline, filtering files,
 * and pulling a share token out of the url. no dom, no fetch, so it's tested
 * (dentalFormat.test.ts).
 */

/** what each visit kind is called on the page, in the order the filter chips show them. */
export const VISIT_KIND_LABELS: Record<DentalVisitKind, string> = {
  procedure: "Procedures",
  exam: "Exams",
  consult: "Consults",
  "follow-up": "Follow-ups",
  cleaning: "Cleanings",
  other: "Other",
};

/** what one visit of each kind is called, on its card. */
export const VISIT_KIND_NAMES: Record<DentalVisitKind, string> = {
  procedure: "Procedure",
  exam: "Exam",
  consult: "Consult",
  "follow-up": "Follow-up",
  cleaning: "Cleaning",
  other: "Visit",
};

/**
 * the records without the private paperwork, so the main views only show what's about care.
 * the admin gets the private ones in their own tab; share links never get them at all.
 *
 * @param {DentalRecords} data - everything that was loaded.
 * @returns {DentalRecords} a copy with no private records, and visits no longer pointing at them.
 */
export function withoutPrivate(data: DentalRecords): DentalRecords {
  const records = data.records.filter((record) => !record.private);
  const sharedIds = new Set(records.map((record) => record.id));
  const visits = data.visits.map((visit) => ({ ...visit, records: visit.records.filter((id) => sharedIds.has(id)) }));
  return { ...data, records, visits };
}

/** what each record category is called, in the order the files view groups them. */
export const CATEGORY_LABELS: Record<DentalRecordCategory, string> = {
  report: "Reports and letters",
  "clinical-notes": "Clinical notes",
  imaging: "X-rays and photos",
  "perio-chart": "Perio charts",
  "treatment-plan": "Treatment plans",
  consent: "Consent forms",
  prescription: "Prescriptions",
  lab: "Lab slips",
  "visit-slip": "Visit slips",
  insurance: "Insurance",
  registration: "Registration and health history",
  other: "Other",
};

/** the url hash a share link carries its token in: tyler-schwenk.com/dental#share=<token>. */
export const SHARE_HASH_KEY = "share";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * a YYYY-MM-DD date as "Nov 5, 2025". read by hand rather than with Date, which would take
 * it as utc midnight and show the day before anywhere west of greenwich.
 *
 * @param {string | null} isoDate - the date, or null.
 * @returns {string} the readable date, "Undated" for null, or the input as is if it can't be read.
 */
export function formatDentalDate(isoDate: string | null): string {
  if (!isoDate) return "Undated";
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) return isoDate;
  const [, year, month, day] = match;
  return `${MONTH_NAMES[Number(month) - 1]} ${Number(day)}, ${year}`;
}

/** one row on the timeline: a visit, or an image shown on its own date. */
export type TimelineEntry =
  | { type: "visit"; date: string; visit: DentalVisit }
  | { type: "image"; date: string; record: DentalRecord };

/** what the timeline's showing. */
export interface TimelineFilter {
  /** visit kinds to show; empty means all of them. */
  kinds: DentalVisitKind[];
  /** also put each x-ray and photo on the timeline as its own row. */
  showImaging: boolean;
  /** oldest first instead of newest first. */
  oldestFirst: boolean;
}

/**
 * the timeline: visits (filtered by kind) and, if asked, every dated image, newest first
 * unless asked otherwise. on the same day, the visit comes before its images either way.
 *
 * @param {DentalVisit[]} visits - every visit.
 * @param {DentalRecord[]} records - every record; only dated imaging is used.
 * @param {TimelineFilter} filter - what to show.
 * @returns {TimelineEntry[]} the rows, in order.
 */
export function buildTimeline(visits: DentalVisit[], records: DentalRecord[], filter: TimelineFilter): TimelineEntry[] {
  const shownVisits = visits.filter((visit) => filter.kinds.length === 0 || filter.kinds.includes(visit.kind));
  const entries: TimelineEntry[] = shownVisits.map((visit) => ({ type: "visit", date: visit.date, visit }));
  if (filter.showImaging) {
    for (const record of imagingRecords(records)) {
      entries.push({ type: "image", date: record.date as string, record });
    }
  }
  const direction = filter.oldestFirst ? 1 : -1;
  return entries.sort((a, b) => {
    if (a.date !== b.date) return (a.date < b.date ? -1 : 1) * direction;
    if (a.type === b.type) return 0;
    return a.type === "visit" ? -1 : 1;
  });
}

/**
 * the dated x-rays and photos, newest first.
 *
 * @param {DentalRecord[]} records - every record.
 * @param {string | null} [tooth] - only ones showing this tooth; null for all.
 * @returns {DentalRecord[]} the imaging records.
 */
export function imagingRecords(records: DentalRecord[], tooth: string | null = null): DentalRecord[] {
  return records
    .filter((record) => record.category === "imaging" && record.date !== null)
    .filter((record) => tooth === null || record.teeth.includes(tooth))
    .sort(newestFirst);
}

/**
 * every tooth that shows up in the imaging, in tooth-number order.
 *
 * @param {DentalRecord[]} records - every record.
 * @returns {string[]} the tooth numbers.
 */
export function imagingTeeth(records: DentalRecord[]): string[] {
  const teeth = new Set(imagingRecords(records).flatMap((record) => record.teeth));
  return [...teeth].sort((a, b) => Number(a) - Number(b));
}

/** how many teeth an adult has, numbered 1-32 (universal numbering). */
const ADULT_TEETH_PER_ARCH = 16;

/** the upper teeth as a dentist's chart shows them: the patient's right (#1) on the left. */
export const UPPER_TEETH: string[] = Array.from({ length: ADULT_TEETH_PER_ARCH }, (_, i) => String(i + 1));

/** the lower teeth as a dentist's chart shows them, under the upper ones: #32 on the left. */
export const LOWER_TEETH: string[] = Array.from({ length: ADULT_TEETH_PER_ARCH }, (_, i) => String(2 * ADULT_TEETH_PER_ARCH - i));

/** everything the records say about one tooth. */
export interface ToothHistory {
  /** where it stands now. */
  statuses: DentalToothStatus[];
  /** visits that involved it, newest first. */
  visits: DentalVisit[];
  /** x-rays and photos that show it, newest first. */
  images: DentalRecord[];
  /** any other file about it (reports, plans), newest first. */
  files: DentalRecord[];
}

/**
 * everything the records say about one tooth: its status, visits, images and other files.
 *
 * @param {DentalRecords} data - the records.
 * @param {string} tooth - the universal tooth number.
 * @returns {ToothHistory} what there is about it.
 */
export function toothHistory(data: DentalRecords, tooth: string): ToothHistory {
  return {
    statuses: data.tooth_status.filter((status) => status.teeth.includes(tooth)),
    visits: newestVisitsFirst(data.visits.filter((visit) => visit.teeth.includes(tooth))),
    images: imagingRecords(data.records, tooth),
    files: data.records.filter((record) => record.category !== "imaging" && record.teeth.includes(tooth)).sort(newestFirst),
  };
}

/**
 * visits newest first, as a copy.
 *
 * @param {DentalVisit[]} visits - the visits.
 * @returns {DentalVisit[]} sorted newest first.
 */
export function newestVisitsFirst(visits: DentalVisit[]): DentalVisit[] {
  return [...visits].sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
}

/**
 * the overview's key files, in the order it lists them. ones a share link can't see aren't there.
 *
 * @param {DentalRecords} data - the records.
 * @returns {DentalRecord[]} the key files.
 */
export function keyRecords(data: DentalRecords): DentalRecord[] {
  const byId = new Map(data.records.map((record) => [record.id, record]));
  return data.overview.key_records.map((id) => byId.get(id)).filter((record): record is DentalRecord => record !== undefined);
}

/**
 * how each tooth shows on the chart: "watch" if its status says to keep an eye on it,
 * "history" if anything mentions it, and left out if nothing does.
 *
 * @param {DentalRecords} data - the records.
 * @returns {Map<string, "watch" | "history">} tooth number to how it shows.
 */
export function toothMarks(data: DentalRecords): Map<string, "watch" | "history"> {
  const marks = new Map<string, "watch" | "history">();
  const mentioned = [
    ...data.tooth_status.flatMap((status) => status.teeth),
    ...data.visits.flatMap((visit) => visit.teeth),
    ...data.records.flatMap((record) => record.teeth),
  ];
  for (const tooth of mentioned) marks.set(tooth, "history");
  for (const status of data.tooth_status.filter((item) => item.watch)) {
    for (const tooth of status.teeth) marks.set(tooth, "watch");
  }
  return marks;
}

/**
 * the files matching a search and category, grouped by category in CATEGORY_LABELS order,
 * each group newest first (undated last).
 *
 * @param {DentalRecord[]} records - every record.
 * @param {string} query - words to look for in the title, file name, notes and teeth.
 * @param {DentalRecordCategory | null} category - only this category; null for all.
 * @returns {Array<{ category: DentalRecordCategory; records: DentalRecord[] }>} the non-empty groups.
 */
export function groupRecords(
  records: DentalRecord[],
  query: string,
  category: DentalRecordCategory | null
): Array<{ category: DentalRecordCategory; records: DentalRecord[] }> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = records.filter(
    (record) => (category === null || record.category === category) && words.every((word) => searchText(record).includes(word))
  );
  const categories = Object.keys(CATEGORY_LABELS) as DentalRecordCategory[];
  return categories
    .map((group) => ({ category: group, records: matching.filter((record) => record.category === group).sort(newestFirst) }))
    .filter((group) => group.records.length > 0);
}

/**
 * everything a file search looks through, lowercased.
 *
 * @param {DentalRecord} record - the record.
 * @returns {string} its searchable text.
 */
function searchText(record: DentalRecord): string {
  const teeth = record.teeth.map((tooth) => `#${tooth}`).join(" ");
  return `${record.title} ${record.file} ${record.notes ?? ""} ${teeth}`.toLowerCase();
}

/**
 * orders records newest first, undated ones last.
 *
 * @param {DentalRecord} a - one record.
 * @param {DentalRecord} b - another.
 * @returns {number} negative if a goes first.
 */
function newestFirst(a: DentalRecord, b: DentalRecord): number {
  if (a.date === b.date) return 0;
  if (a.date === null) return 1;
  if (b.date === null) return -1;
  return a.date > b.date ? -1 : 1;
}

/**
 * pulls a share link's token out of the url hash.
 *
 * @param {string} hash - window.location.hash, like "#share=abc".
 * @returns {string | null} the token, or null if there isn't one.
 */
export function readShareToken(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get(SHARE_HASH_KEY);
  return token ? token : null;
}

/**
 * the link to send someone for a share token. the token goes in the hash, which browsers
 * never send to a server, so it stays out of logs.
 *
 * @param {string} origin - the site's origin, like https://tyler-schwenk.com.
 * @param {string} token - the share token.
 * @returns {string} the link.
 */
export function shareLink(origin: string, token: string): string {
  return `${origin}/dental#${SHARE_HASH_KEY}=${encodeURIComponent(token)}`;
}

/**
 * a tel: link for a phone number as written ("(858) 541-7676").
 *
 * @param {string} phone - the number, any formatting.
 * @returns {string} like "tel:8585417676".
 */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/**
 * whether a file is an image the page can show inline (rather than a pdf or anything else).
 *
 * @param {DentalRecord} record - the record.
 * @returns {boolean} true for jpg, png, gif and webp.
 */
export function isImageFile(record: DentalRecord): boolean {
  return /\.(jpe?g|png|gif|webp)$/i.test(record.file);
}

/**
 * just the file's name, without any folder.
 *
 * @param {DentalRecord} record - the record.
 * @returns {string} its file name.
 */
export function fileName(record: DentalRecord): string {
  return record.file.split("/").pop() ?? record.file;
}

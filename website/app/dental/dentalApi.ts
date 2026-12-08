import { API_BASE } from "@/lib/api";
import { ApiError, HTTP_UNAUTHORIZED, ensureOk, readJson, sendRequest } from "@/lib/http";

/**
 * the dental records page's backend calls and types (pi/services/website-backend/app/routers/dental.py).
 * nothing here is public: every call carries either the admin's JWT or a share link's token.
 */

/** what kind of document a record is. */
export type DentalRecordCategory =
  | "report"
  | "clinical-notes"
  | "perio-chart"
  | "imaging"
  | "treatment-plan"
  | "consent"
  | "prescription"
  | "visit-slip"
  | "lab"
  | "insurance"
  | "registration"
  | "other";

/** what sort of visit it was. */
export type DentalVisitKind = "exam" | "procedure" | "follow-up" | "cleaning" | "consult" | "other";

/** a dentist, practice or lab. */
export interface DentalProvider {
  id: string;
  name: string;
  role: string;
  practice: string | null;
  address: string | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  website: string | null;
}

/** one appointment. dates are YYYY-MM-DD. */
export interface DentalVisit {
  date: string;
  provider: string;
  kind: DentalVisitKind;
  title: string;
  summary: string;
  clinical_notes: string | null;
  teeth: string[];
  records: string[];
}

/** one file. private ones (registration, insurance, billing) only ever reach the admin. */
export interface DentalRecord {
  id: string;
  file: string;
  title: string;
  category: DentalRecordCategory;
  date: string | null;
  provider: string | null;
  teeth: string[];
  notes: string | null;
  private: boolean;
}

/** who's looking: the admin, or a share link (with who it's for and when it runs out). */
export interface DentalViewer {
  kind: "admin" | "share";
  label: string | null;
  expires_at: string | null;
}

/** a "when was the last..." date, like the last cleaning. date is YYYY-MM-DD, or null if it's not in the records. */
export interface DentalKeyDate {
  label: string;
  date: string | null;
  note: string | null;
}

/** where a tooth (or a run of teeth sharing one thing, like a retainer wire) stands now. */
export interface DentalToothStatus {
  teeth: string[];
  status: string;
  detail: string | null;
  watch: boolean;
}

/** the snapshot at the top, written for a dentist taking the patient on. */
export interface DentalOverview {
  /** why he's seeing this dentist, so the office can book the right one. */
  reason: string | null;
  summary: string;
  alerts: string[];
  good_to_know: string[];
  open_items: string[];
  key_dates: DentalKeyDate[];
  not_included: string[];
  /** ids of the few files worth opening first. */
  key_records: string[];
}

/** everything on the page. */
export interface DentalRecords {
  patient: { name: string; dob: string | null };
  updated: string;
  overview: DentalOverview;
  tooth_status: DentalToothStatus[];
  providers: DentalProvider[];
  visits: DentalVisit[];
  records: DentalRecord[];
  viewer: DentalViewer;
}

/** a share link as the admin sees it. times are UTC without a zone. */
export interface DentalShare {
  id: number;
  label: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  expired: boolean;
}

/** a share link just made: the only time its token comes back. */
export interface DentalShareCreated extends DentalShare {
  token: string;
}

/** how the page gets in: the admin's login, or the token from a share link. */
export type DentalAccess = { kind: "admin"; token: string } | { kind: "share"; token: string };

/** the request header a share token goes in. */
const SHARE_HEADER = "X-Dental-Share";

const UNREACHABLE = `couldn't reach ${API_BASE}, check your connection`;

/**
 * the headers that prove who's asking.
 *
 * @param {DentalAccess} access - the admin login or a share token.
 * @returns {Record<string, string>} the header to send.
 */
function accessHeaders(access: DentalAccess): Record<string, string> {
  if (access.kind === "admin") return { Authorization: `Bearer ${access.token}` };
  return { [SHARE_HEADER]: access.token };
}

/**
 * sends a request with the access header.
 *
 * @param {DentalAccess} access - who's asking.
 * @param {string} path - path under the api.
 * @param {RequestInit} [init] - fetch options.
 * @returns {Promise<Response>} the response, ok or not.
 * @throws {ApiError} when nothing answers.
 */
function dentalFetch(access: DentalAccess, path: string, init: RequestInit = {}): Promise<Response> {
  return sendRequest(`${API_BASE}${path}`, { ...init, headers: { ...init.headers, ...accessHeaders(access) } }, UNREACHABLE);
}

/**
 * whether an error means the login or link no longer works.
 *
 * @param {unknown} err - a caught error.
 * @returns {boolean} true for a 401.
 */
export function isAccessDenied(err: unknown): boolean {
  return err instanceof ApiError && err.status === HTTP_UNAUTHORIZED;
}

/**
 * loads the overview, timeline, providers and file list.
 *
 * @param {DentalAccess} access - who's asking.
 * @returns {Promise<DentalRecords>} everything on the page.
 * @throws {ApiError} 401 for a dead login or link, 503 when the records aren't on the pi.
 */
export async function fetchDentalRecords(access: DentalAccess): Promise<DentalRecords> {
  return readJson<DentalRecords>(await dentalFetch(access, "/dental"), "couldn't load the records");
}

/**
 * downloads one record's file.
 *
 * @param {DentalAccess} access - who's asking.
 * @param {string} recordId - the record's id.
 * @returns {Promise<Blob>} the file.
 * @throws {ApiError} when it can't be fetched.
 */
export async function fetchRecordFile(access: DentalAccess, recordId: string): Promise<Blob> {
  const res = await dentalFetch(access, `/dental/files/${encodeURIComponent(recordId)}`);
  await ensureOk(res, "couldn't load that file");
  return res.blob();
}

/**
 * downloads every file in one zip, with a README.txt summary.
 *
 * @param {DentalAccess} access - who's asking.
 * @returns {Promise<Blob>} the zip.
 * @throws {ApiError} when it can't be fetched.
 */
export async function fetchAllRecordsZip(access: DentalAccess): Promise<Blob> {
  const res = await dentalFetch(access, "/dental/download");
  await ensureOk(res, "couldn't build the download");
  return res.blob();
}

/**
 * every share link, newest first. admin only.
 *
 * @param {string} adminToken - the admin JWT.
 * @returns {Promise<DentalShare[]>} the links.
 * @throws {ApiError} when it fails.
 */
export async function listShares(adminToken: string): Promise<DentalShare[]> {
  return readJson<DentalShare[]>(await dentalFetch({ kind: "admin", token: adminToken }, "/dental/shares"), "couldn't load share links");
}

/**
 * makes a share link. admin only.
 *
 * @param {string} adminToken - the admin JWT.
 * @param {string} label - who it's for.
 * @param {number} expiresInDays - how long it works.
 * @returns {Promise<DentalShareCreated>} the link, with its token (shown this once).
 * @throws {ApiError} when it fails.
 */
export async function createShare(adminToken: string, label: string, expiresInDays: number): Promise<DentalShareCreated> {
  const res = await dentalFetch({ kind: "admin", token: adminToken }, "/dental/shares", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label, expires_in_days: expiresInDays }),
  });
  return readJson<DentalShareCreated>(res, "couldn't make the share link");
}

/**
 * turns a share link off for good. admin only.
 *
 * @param {string} adminToken - the admin JWT.
 * @param {number} shareId - the link's id.
 * @throws {ApiError} when it fails.
 */
export async function revokeShare(adminToken: string, shareId: number): Promise<void> {
  const res = await dentalFetch({ kind: "admin", token: adminToken }, `/dental/shares/${shareId}`, { method: "DELETE" });
  await ensureOk(res, "couldn't turn that link off");
}

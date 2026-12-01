import { API_BASE } from "@/lib/api";

/**
 * the bits of talking to the backend that every api module needs: turning a
 * failed response or a dead connection into an error with a readable message.
 * feature-specific rules (a 401 logging someone out, a 403 meaning a taken
 * name) stay in the feature's own api module.
 */

/** the status the backend answers an expired or bad login with. */
export const HTTP_UNAUTHORIZED = 401;

/** the status the backend answers a login that's right but not allowed in (yet) with. */
export const HTTP_FORBIDDEN = 403;

/** the status the backend answers a missing thing with. */
export const HTTP_NOT_FOUND = 404;

/** the status the backend answers a taken name or handle with. */
export const HTTP_CONFLICT = 409;

/** the status the backend answers a rate-limited request with. */
export const HTTP_TOO_MANY_REQUESTS = 429;

/** status for an error where no response came back at all. */
export const STATUS_UNREACHABLE = 0;

/** a failed request. status is the http status, or STATUS_UNREACHABLE when nothing answered. */
export class ApiError extends Error {
  readonly status: number;

  /**
   * @param {string} message - what went wrong, readable as is.
   * @param {number} status - the http status, or STATUS_UNREACHABLE.
   */
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * the `detail` field of a failed response's json body, whatever shape it has.
 *
 * @param {Response} res - a non-ok response.
 * @returns {Promise<unknown>} fastapi's detail (a string, or a list for a 422), or undefined if there's no json body.
 */
export async function errorDetail(res: Response): Promise<unknown> {
  const body = await res.json().catch(() => ({}));
  return body?.detail;
}

/**
 * why a response failed, in a short phrase.
 *
 * @param {Response} res - a non-ok response.
 * @returns {Promise<string>} the backend's detail when it's a string, else "HTTP <status>".
 */
export async function failureReason(res: Response): Promise<string> {
  const detail = await errorDetail(res);
  return typeof detail === "string" ? detail : `HTTP ${res.status}`;
}

/**
 * sends a request, turning a dead connection into an ApiError.
 *
 * @param {string} url - absolute url.
 * @param {RequestInit} init - fetch options.
 * @param {string} unreachable - the message when nothing answers.
 * @returns {Promise<Response>} the response, ok or not.
 * @throws {ApiError} with STATUS_UNREACHABLE when the request can't be made. aborts pass through untouched.
 */
export async function sendRequest(url: string, init: RequestInit, unreachable: string): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(unreachable, STATUS_UNREACHABLE);
  }
}

/**
 * throws if a response isn't ok.
 *
 * @param {Response} res - the response.
 * @param {string} failure - what failed, like "couldn't load the chat"; the backend's reason is appended.
 * @throws {ApiError} like "couldn't load the chat: HTTP 500".
 */
export async function ensureOk(res: Response, failure: string): Promise<void> {
  if (!res.ok) throw new ApiError(`${failure}: ${await failureReason(res)}`, res.status);
}

/**
 * reads a response's json, throwing if it failed.
 *
 * @param {Response} res - the response.
 * @param {string} failure - what failed, for the error message.
 * @returns {Promise<T>} the parsed body.
 * @throws {ApiError} when the response isn't ok.
 */
export async function readJson<T>(res: Response, failure: string): Promise<T> {
  await ensureOk(res, failure);
  return (await res.json()) as T;
}

/**
 * fetches json from the backend, or throws with what went wrong.
 *
 * @param {string} url - absolute url.
 * @param {RequestInit} init - fetch options.
 * @param {string} failure - what failed, like "couldn't load the chat".
 * @returns {Promise<T>} the parsed body.
 * @throws {ApiError} when the backend can't be reached or answers with an error.
 */
export async function fetchJson<T>(url: string, init: RequestInit, failure: string): Promise<T> {
  const res = await sendRequest(url, init, `${failure}: couldn't reach ${API_BASE}, check your connection`);
  return readJson<T>(res, failure);
}

/** the words a visitor sees when a form submit fails. */
export interface SubmitMessages {
  /** nothing answered. */
  unreachable: string;
  /** the backend said 429. leave out to treat it like any other failure. */
  rateLimited?: string;
  /** the backend failed without a reason of its own. */
  fallback: string;
}

/**
 * sends a request whose failure goes straight under a form: the message is already
 * worded for a visitor (the rate limit text, the backend's own reason, or a fallback).
 *
 * @param {string} url - absolute url.
 * @param {RequestInit} init - fetch options.
 * @param {SubmitMessages} messages - what to say for each kind of failure.
 * @returns {Promise<Response>} the ok response.
 * @throws {ApiError} with a message fit to show as is. status 401 passes through for callers that log out on it.
 */
export async function submitRequest(url: string, init: RequestInit, messages: SubmitMessages): Promise<Response> {
  const res = await sendRequest(url, init, messages.unreachable);
  if (res.status === HTTP_TOO_MANY_REQUESTS && messages.rateLimited) throw new ApiError(messages.rateLimited, res.status);
  if (!res.ok) {
    const detail = await errorDetail(res);
    throw new ApiError(typeof detail === "string" ? detail : messages.fallback, res.status);
  }
  return res;
}

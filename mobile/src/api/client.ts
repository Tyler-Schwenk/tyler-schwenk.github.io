import { API_BASE } from "@/lib/api";
import { ApiError, errorDetail, HTTP_TOO_MANY_REQUESTS, sendRequest } from "@/lib/http";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type RequestOptions = {
  method?: Method;
  /** sent as json. */
  json?: unknown;
  form?: FormData | URLSearchParams;
  token?: string | null;
};

/** the first problem in a pydantic 422, without its "Value error, ". */
function validationProblem(detail: unknown): string | null {
  if (!Array.isArray(detail)) return null;
  const message: unknown = detail[0]?.msg;
  return typeof message === "string" ? message.replace(/^Value error, /, "") : null;
}

async function failureMessage(response: Response, failure: string): Promise<string> {
  if (response.status === HTTP_TOO_MANY_REQUESTS) return `${failure}: too many tries from here. wait a minute and try again.`;
  const detail = await errorDetail(response);
  if (typeof detail === "string") return detail;
  return `${failure}: ${validationProblem(detail) ?? `the den answered ${response.status}. try again in a bit.`}`;
}

/** the body, and what to call it. a phone's fetch doesn't name a url-encoded form itself. */
function bodyOf({ json, form }: RequestOptions): { body: string | FormData | undefined; contentType: string | null } {
  if (json !== undefined) return { body: JSON.stringify(json), contentType: "application/json" };
  if (form instanceof URLSearchParams) return { body: form.toString(), contentType: "application/x-www-form-urlencoded" };
  return { body: form, contentType: null };
}

/**
 * asks the backend for something. failure is what to say went wrong, like "couldn't load
 * your profile". throws an ApiError worded to show as it is.
 */
export async function request<T>(path: string, failure: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", token } = options;
  const { body, contentType } = bodyOf(options);
  const headers: Record<string, string> = {};
  if (contentType) headers["Content-Type"] = contentType;
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await sendRequest(
    `${API_BASE}${path}`,
    { method, headers, body },
    `${failure}: can't reach the den. check your connection and try again.`
  );
  if (!response.ok) throw new ApiError(await failureMessage(response, failure), response.status);
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

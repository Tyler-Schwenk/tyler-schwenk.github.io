import type { Login, Member } from "~/api/den";

/** a stand-in for the backend, for tests: answers each "METHOD /path" with whatever it's told to. */

type Answer = { status?: number; body?: unknown };
type Call = { route: string; body: unknown; headers: Record<string, string> };

export function fakeBackend(answers: Record<string, Answer | (() => Answer) | "offline">) {
  const calls: Call[] = [];
  global.fetch = jest.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { pathname } = new URL(String(input));
    const route = `${init.method ?? "GET"} ${pathname}`;
    const body = typeof init.body === "string" && init.body.startsWith("{") ? (JSON.parse(init.body) as unknown) : init.body;
    calls.push({ route, body, headers: (init.headers ?? {}) as Record<string, string> });
    const answer = answers[route];
    if (answer === undefined) throw new Error(`the test doesn't say what ${route} answers`);
    if (answer === "offline") throw new TypeError("Network request failed");
    const { status = 200, body: sent } = typeof answer === "function" ? answer() : answer;
    return new Response(sent === undefined ? null : JSON.stringify(sent), { status });
  }) as typeof fetch;
  return { calls, routes: () => calls.map((call) => call.route) };
}

export const MEMBER: Member = {
  id: 7,
  email: "moth@example.com",
  name: "moth fan",
  avatar: 3,
  photo_id: null,
  owner_key: "moth-owner-key-0123456",
  is_admin_member: false,
  dj: null,
};

export const LOGIN: Login = { access_token: "a-token", member: MEMBER };

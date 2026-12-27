import type { DjGuestMe } from "@/app/opium-den/djApi";
import { request } from "./client";

/** the backend's /den endpoints, which only the app uses (pi/docs/api.md#den-app). */

/** someone's own account (DenMemberMe in the backend). */
export type Member = {
  id: number;
  /** null for the site's admin, and for a dj who never gave one. */
  email: string | null;
  name: string;
  avatar: number;
  /** the picture they stand in the room as, null for their dancer. */
  photo_id: number | null;
  /** the secret that makes them the same person in the rooms on every device. */
  owner_key: string;
  is_admin_member: boolean;
  /** null without a dj account. */
  dj: DjGuestMe | null;
};

export type Login = { access_token: string; member: Member };

export type SignUp = { email: string; password: string; name: string; avatar: number };

export type ReportReason = "harassment" | "hate" | "sexual" | "spam" | "other";

/** what's being reported: a chat message, or someone in a live room. */
export type ReportTarget = { message_id: number } | { author_id: string; room: string };

export type PushSettings = { token: string; all_djs: boolean; dj_ids: number[] };

export function signUp(account: SignUp): Promise<Login> {
  return request("/den/signup", "couldn't make your profile", { method: "POST", json: account });
}

export function logIn(username: string, password: string): Promise<Login> {
  return request("/den/login", "couldn't log you in", { method: "POST", form: new URLSearchParams({ username, password }) });
}

export function refreshLogin(token: string): Promise<Login> {
  return request("/den/refresh", "couldn't load your profile", { method: "POST", token });
}

/** answers the same whether or not anyone has that login, so this working doesn't mean an email went out. */
export function requestPasswordReset(login: string): Promise<void> {
  return request("/den/password-reset", "couldn't send a reset link", { method: "POST", json: { login } });
}

export function confirmPasswordReset(token: string, newPassword: string): Promise<Login> {
  return request("/den/password-reset/confirm", "couldn't set your new password", {
    method: "POST",
    json: { token, new_password: newPassword },
  });
}

export function savePushSettings(settings: PushSettings, token: string | null): Promise<void> {
  return request("/den/push", "couldn't turn on notifications", { method: "PUT", json: settings, token });
}

export function turnPushOff(pushToken: string): Promise<void> {
  return request("/den/push/off", "couldn't turn off notifications", { method: "POST", json: { token: pushToken } });
}

export function sendReport(target: ReportTarget, reason: ReportReason, note: string): Promise<void> {
  return request("/dj/reports", "couldn't send your report", { method: "POST", json: { ...target, reason, note } });
}

import { DJ_CHAT_NICKNAME_MAX_LENGTH, DJ_GUEST_PASSWORD_MIN_LENGTH } from "@/app/opium-den/djApi";

// close enough to catch a slip: the backend's the real check
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const NAME_MAX_LENGTH = DJ_CHAT_NICKNAME_MAX_LENGTH;

export function emailProblem(email: string): string | null {
  return EMAIL_PATTERN.test(email.trim()) ? null : "That doesn't look like an email address.";
}

export function newPasswordProblem(password: string): string | null {
  return password.length >= DJ_GUEST_PASSWORD_MIN_LENGTH ? null : `At least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`;
}

export function nameProblem(name: string): string | null {
  return name.trim() ? null : "Pick a name.";
}

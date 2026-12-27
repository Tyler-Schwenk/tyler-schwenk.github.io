import { DJ_GUEST_HANDLE_MAX_LENGTH, DJ_GUEST_HANDLE_MIN_LENGTH, DJ_GUEST_HANDLE_PATTERN } from "@/app/opium-den/djApi";

/** dj handles, shared by the site's signup and the phone app's. */

/**
 * a handle made from a name, like "DJ Trace Point" to "dj-trace-point". blank if the
 * name's got nothing a handle can use.
 */
export function handleFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, DJ_GUEST_HANDLE_MAX_LENGTH);
}

/** what's wrong with a handle, or null if it's good (or still blank). */
export function handleProblem(handle: string): string | null {
  if (!handle) return null;
  if (handle.length < DJ_GUEST_HANDLE_MIN_LENGTH) return `At least ${DJ_GUEST_HANDLE_MIN_LENGTH} characters.`;
  if (!DJ_GUEST_HANDLE_PATTERN.test(handle)) return "Lowercase letters, digits and dashes, no dash at either end.";
  return null;
}

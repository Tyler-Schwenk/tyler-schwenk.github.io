import { router } from "expo-router";
import { session } from "~/session/session";

/** what needs a profile, for saying why on the way in. */
export type ProfileReason = "chat" | "dj" | "picture";

let waiting: ((hasProfile: boolean) => void) | null = null;

/**
 * makes sure someone has a profile, asking only if they don't: a sheet comes up over what
 * they were doing, and this resolves once it's gone, true if they've got one now.
 */
export function askForProfile(reason: ProfileReason): Promise<boolean> {
  if (session.getState().token !== null) return Promise.resolve(true);
  waiting?.(false);
  return new Promise((resolve) => {
    waiting = resolve;
    router.push({ pathname: "/join", params: { reason } });
  });
}

/** the sheet's closed, whichever way it went. */
export function finishAsking(): void {
  waiting?.(session.getState().token !== null);
  waiting = null;
}

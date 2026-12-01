"use client";

import { useEffect, useState } from "react";
import { chatOwnerKey } from "@/components/opium-den/useDjChat";

/**
 * sha256 of a string, as lowercase hex, matching python's hashlib.sha256(...).hexdigest().
 *
 * @param {string} text - what to hash.
 * @returns {Promise<string>} the hex digest.
 */
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * this browser's listener id for the live stream's url (djLiveTrack): the sha256 of its
 * chat owner key, the same as the pi's hash_key, so the pi knows who's listening without
 * the secret key ever going in a url. worked out once as the site loads, so it's ready by
 * the time anyone taps listen and the stream can start straight from the tap.
 *
 * @returns {string | null} the id, or null until it's worked out (or if the browser can't
 *   hash, which only happens off https, like the dev server on a LAN address).
 */
export function useListenerId(): string | null {
  const [listenerId, setListenerId] = useState<string | null>(null);
  useEffect(() => {
    if (!crypto.subtle) {
      console.error("can't work out a listener id: crypto.subtle needs https (or localhost), so the live stream won't play here");
      return;
    }
    sha256Hex(chatOwnerKey())
      .then(setListenerId)
      .catch((err: Error) => console.error(`couldn't work out a listener id, so the live stream won't play: ${err.message}`));
  }, []);
  return listenerId;
}

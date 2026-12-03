"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { SKIP_BACK_S, SKIP_FORWARD_S, type AudioPlayer } from "./useAudioPlayer";

// only on the den's own pages: elsewhere the keys belong to the page (the gallery's arrows, the console)
const SHORTCUT_PATH_PREFIX = "/opium-den";
// focus on any of these means the key is for them (typing, a slider's arrows, a button's space)
const INTERACTIVE_SELECTOR = "input, textarea, select, button, a, [contenteditable], [role='slider']";
// an open dialog (a cover shown full screen) gets the keys to itself
const OPEN_DIALOG_SELECTOR = "[aria-modal='true']";

/**
 * whether a key press should be left alone: typed into something, aimed at a focused
 * control, a dialog's open, or it's a shortcut of the browser's own.
 *
 * @param {KeyboardEvent} event - the key press.
 * @returns {boolean} true to ignore it.
 */
function leaveKeyAlone(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return true;
  const target = event.target;
  if (target instanceof Element && target.closest(INTERACTIVE_SELECTOR)) return true;
  return document.querySelector(OPEN_DIALOG_SELECTOR) !== null;
}

/**
 * what a key does to the player, if anything.
 *
 * @param {string} key - KeyboardEvent.key.
 * @param {AudioPlayer} player - the shared player, with something loaded.
 * @returns {(() => void) | null} the action, or null for a key that isn't a shortcut.
 */
function shortcutFor(key: string, player: AudioPlayer): (() => void) | null {
  const track = player.track;
  if (!track) return null;
  switch (key) {
    case " ":
    case "k":
      return () => player.toggle(track);
    case "ArrowLeft":
      return () => player.seekBy(-SKIP_BACK_S);
    case "ArrowRight":
      return () => player.seekBy(SKIP_FORWARD_S);
    case "m":
      return player.toggleMute;
    default:
      return null;
  }
}

/**
 * keyboard shortcuts for the den's player, on the den's pages while something's loaded:
 * space (or k) plays and pauses, left and right skip back 15 s and forward 30 s, m mutes.
 * keys meant for a text box, a focused control or an open dialog are left alone.
 *
 * @param {AudioPlayer} player - the shared player.
 *
 * Side effects: listens for keydown on the window.
 */
export function usePlayerShortcuts(player: AudioPlayer): void {
  const onDenPage = (usePathname() ?? "").startsWith(SHORTCUT_PATH_PREFIX);
  const loaded = player.track !== null;
  // the player changes every few hundred ms while playing; the listener reads the latest without re-subscribing
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  useEffect(() => {
    if (!onDenPage || !loaded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (leaveKeyAlone(event)) return;
      const action = shortcutFor(event.key, playerRef.current);
      if (!action) return;
      // space would scroll the page, arrows too
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onDenPage, loaded]);
}

/**
 * sending the player's audio to a speaker or tv: AirPlay in Safari (iphone, ipad, mac), and
 * the Remote Playback API elsewhere (Chromecast from Chrome on android). each browser only
 * says a target's around once it's seen one, so the button only shows then.
 */

/** Safari's own AirPlay bits on a media element, which typescript's dom types don't have. */
type AirPlayAudio = HTMLAudioElement & { webkitShowPlaybackTargetPicker?: () => void };

/** Safari's event saying whether an AirPlay target is around. */
type AirPlayAvailabilityEvent = Event & { availability?: "available" | "not-available" };

const AIRPLAY_AVAILABILITY_EVENT = "webkitplaybacktargetavailabilitychanged";

/**
 * whether this browser has Safari's AirPlay picker.
 *
 * @param {HTMLAudioElement} audio - the player's element.
 * @returns {boolean} true in Safari.
 */
function hasAirPlay(audio: HTMLAudioElement): boolean {
  return typeof (audio as AirPlayAudio).webkitShowPlaybackTargetPicker === "function";
}

/**
 * keeps track of whether there's anywhere to send the audio.
 *
 * @param {HTMLAudioElement} audio - the player's element.
 * @param {(available: boolean) => void} onChange - called whenever that changes.
 * @returns {() => void} stops watching.
 *
 * Side effects: lets Safari AirPlay the element, and listens for targets.
 */
export function watchCastTargets(audio: HTMLAudioElement, onChange: (available: boolean) => void): () => void {
  if (hasAirPlay(audio)) {
    audio.setAttribute("x-webkit-airplay", "allow");
    const onAvailability = (event: Event) => onChange((event as AirPlayAvailabilityEvent).availability === "available");
    audio.addEventListener(AIRPLAY_AVAILABILITY_EVENT, onAvailability);
    return () => audio.removeEventListener(AIRPLAY_AVAILABILITY_EVENT, onAvailability);
  }
  if (!audio.remote) return () => undefined;
  // browsers that can't cast audio say so by rejecting, which just means no button
  audio.remote.watchAvailability(onChange).catch((err: unknown) => console.info("no casting in this browser", err));
  return () => {
    audio.remote.cancelWatchAvailability().catch(() => undefined);
  };
}

/**
 * opens the browser's own list of speakers and tvs to send the audio to.
 *
 * @param {HTMLAudioElement} audio - the player's element.
 *
 * Side effects: shows the picker; picking one moves playback there.
 */
export function showCastPicker(audio: HTMLAudioElement): void {
  const airPlay = audio as AirPlayAudio;
  if (airPlay.webkitShowPlaybackTargetPicker) {
    airPlay.webkitShowPlaybackTargetPicker();
    return;
  }
  // closing the list without picking rejects too, so this is only worth a note
  audio.remote?.prompt().catch((err: unknown) => console.info("didn't start casting", err));
}

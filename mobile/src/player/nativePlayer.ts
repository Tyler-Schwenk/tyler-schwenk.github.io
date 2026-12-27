import { createAudioPlayer, setAudioModeAsync, type AudioStatus } from "expo-audio";
import type { PlayerTrack } from "@/app/opium-den/djApi";
import { SKIP_BACK_S, SKIP_FORWARD_S, type NativePlayer, type NativeStatus } from "./engine";

const STATUS_INTERVAL_MS = 500;
const ALBUM = "Opium Den";

function describeTrack(track: PlayerTrack) {
  return { title: track.title, artist: track.subtitle, albumTitle: ALBUM, artworkUrl: track.artSrc ?? undefined };
}

function toNativeStatus(status: AudioStatus): NativeStatus {
  return {
    playing: status.playing,
    isBuffering: status.isBuffering,
    isLoaded: status.isLoaded,
    didJustFinish: status.didJustFinish,
    error: status.error,
    duration: status.duration,
  };
}

/** expo-audio as the engine uses it. plays with the screen off and the silent switch on, and pauses other apps. */
export function createNativePlayer(): NativePlayer {
  setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" }).catch((err: unknown) => {
    console.warn("couldn't set up background audio, so it'll stop when the app's closed", err);
  });
  const player = createAudioPlayer(null, { updateInterval: STATUS_INTERVAL_MS });
  return {
    get currentTime() {
      return player.currentTime;
    },
    play: () => player.play(),
    pause: () => player.pause(),
    load: (uri) => player.replace(uri),
    seekTo: (seconds) => {
      player.seekTo(seconds).catch((err: unknown) => console.warn(`couldn't seek to ${seconds} s`, err));
    },
    showOnLockScreen: (track) => {
      if (track === null) {
        player.clearLockScreenControls();
        return;
      }
      player.setActiveForLockScreen(true, describeTrack(track), {
        isLiveStream: track.live,
        showSeekBackward: !track.live,
        showSeekForward: !track.live,
        seekBackwardIntervalSeconds: SKIP_BACK_S,
        seekForwardIntervalSeconds: SKIP_FORWARD_S,
      });
    },
    onStatus: (listener) => {
      player.addListener("playbackStatusUpdate", (status) => listener(toNativeStatus(status)));
    },
  };
}

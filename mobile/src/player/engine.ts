import { DJ_LIVE_AT_PARAM, type PlayerTrack } from "@/app/opium-den/djApi";
import { withPosition, type SavedPositions } from "@/components/opium-den/setPositions";

export const SKIP_BACK_S = 15;
export const SKIP_FORWARD_S = 30;
// listeners hear the stream about this far behind the decks (the backend's LISTENER_LAG_S)
const LIVE_LISTENER_LAG_S = 8;
// a seek to within this much of what live sounds like just goes live
const LIVE_SNAP_S = 5;
const MS_PER_S = 1000;
export const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000];
export const STALL_TIMEOUT_MS = 10000;
export const SAVE_POSITION_EVERY_S = 10;
// a paused live stream keeps its lock screen controls this long, then hangs up
export const LIVE_HANG_UP_MS = 30000;

/** what to play when a track ends, and from where. null stops there. */
export type FollowWith = (endedTrackId: string) => { track: PlayerTrack; startAtS: number } | null;

/** the parts of expo-audio's status the engine goes by. */
export type NativeStatus = {
  playing: boolean;
  isBuffering: boolean;
  isLoaded: boolean;
  didJustFinish: boolean;
  error: string | null;
  duration: number;
};

/** the phone's audio player, so tests can stand one in (nativePlayer.ts is the real one). */
export type NativePlayer = {
  readonly currentTime: number;
  play: () => void;
  pause: () => void;
  /** loads a url, or null to hang up. */
  load: (uri: string | null) => void;
  seekTo: (seconds: number) => void;
  /** puts a track on the lock screen, or null to take it off. */
  showOnLockScreen: (track: PlayerTrack | null) => void;
  onStatus: (listener: (status: NativeStatus) => void) => void;
};

export type EngineDeps = {
  native: NativePlayer;
  now: () => number;
  /** the app's on screen. in the background a phone can hold timers back, so nothing waits on one. */
  isForeground: () => boolean;
  loadPositions: () => Promise<SavedPositions>;
  savePositions: (positions: SavedPositions) => void;
};

export type PlayerState = {
  track: PlayerTrack | null;
  /** playing, or about to. */
  playing: boolean;
  /** waiting on the network. */
  loading: boolean;
  /** where playback is. for a rewound live stream, seconds since it started. at the live edge it means nothing. */
  positionS: number;
  /** 0 until it's known, and for the live stream. */
  durationS: number;
  /** the live stream's playing (or paused) from earlier on in the set. */
  rewound: boolean;
  /** lost the connection and trying to get it back. */
  reconnecting: boolean;
  error: string | null;
  /** something comes on after this ends. */
  following: boolean;
  /** when the sleep timer pauses it, ms since the epoch. */
  sleepAtMs: number | null;
};

const IDLE: PlayerState = {
  track: null,
  playing: false,
  loading: false,
  positionS: 0,
  durationS: 0,
  rewound: false,
  reconnecting: false,
  error: null,
  following: false,
  sleepAtMs: null,
};

/** how far the live stream's set has got, in seconds since it started. null for a recording, or when the start's unknown. */
export function liveEdgeS(track: PlayerTrack, nowMs: number): number | null {
  if (!track.live || track.liveStartedMs === null) return null;
  return Math.max(0, (nowMs - track.liveStartedMs) / MS_PER_S);
}

/** where to play the live stream from for a seek, or null to just play live. */
function liveSeekTarget(track: PlayerTrack, seconds: number, nowMs: number): number | null {
  const edge = liveEdgeS(track, nowMs);
  if (edge === null) return null;
  const target = Math.max(0, seconds);
  return target >= edge - LIVE_LISTENER_LAG_S - LIVE_SNAP_S ? null : target;
}

function describe(track: PlayerTrack): string {
  return track.live ? "the live stream" : `"${track.title}"`;
}

/**
 * the app's one player, for the live streams and the recorded sets. it follows the same
 * rules as the site's (useAudioPlayer.ts there): pausing live hangs up, a rewound live
 * stream picks up where it was, a dropped connection comes back by itself, and each set
 * remembers its place.
 *
 * it's a plain class rather than hooks because it has to keep working with the screen off,
 * when react isn't rendering. it goes by the native player's status, since the lock
 * screen, a phone call or unplugged headphones can pause it without asking.
 */
export class PlayerEngine {
  private state: PlayerState = IDLE;
  private readonly listeners = new Set<() => void>();
  private positions: SavedPositions = {};
  private lastSavedS: number | null = null;
  private followWith: FollowWith | null = null;
  private onLockScreen: PlayerTrack | null = null;
  /** a url's loaded, even if it's paused. */
  private connected = false;
  /** the latest url has reported in, so an error or an ending is about it and not the one before. */
  private reported = false;
  /** where a recording starts once it's loaded, since it can't seek before. */
  private startAtS: number | null = null;
  /** where in the set a rewound live stream's connection starts, or null when it's live. */
  private liveAtS: number | null = null;
  /** it got going since the last press of play, so a failure now is a lost connection. */
  private hasPlayed = false;
  private attempt = 0;
  private lostAtS: number | null = null;
  /** what we last told the player to do, until its status agrees. after that, a change isn't ours. */
  private expecting: "playing" | "paused" | null = null;
  private pausedLiveAtMs: number | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private hangUpTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly deps: EngineDeps) {
    deps.native.onStatus((status) => this.onStatus(status));
    deps.loadPositions().then((saved) => {
      this.positions = { ...saved, ...this.positions };
    });
  }

  readonly getState = (): PlayerState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** where a set was left off on this phone, or null. */
  savedPosition(trackId: string): number | null {
    return this.positions[trackId]?.s ?? null;
  }

  /**
   * plays a track, or resumes it if it's the one loaded. a set starts from startAtS, or
   * else where it was left off. for live, startAtS is seconds since the stream started, and
   * without it a rewound stream carries on from where it was.
   */
  play(next: PlayerTrack, startAtS?: number, followWith?: FollowWith): void {
    const sameTrack = this.state.track?.id === next.id;
    const resumeLiveAt = sameTrack ? this.livePlaceS() : null;
    if (followWith || !sameTrack) this.followWith = followWith ?? null;
    this.cancelReconnect();
    this.hasPlayed = false;
    this.set({ track: next, following: this.followWith !== null });
    if (next.live) {
      this.connectLive(next, startAtS === undefined ? resumeLiveAt : liveSeekTarget(next, startAtS, this.deps.now()));
      return;
    }
    if (!sameTrack || !this.connected) {
      this.connectSet(next, startAtS ?? this.savedPosition(next.id));
      return;
    }
    if (startAtS !== undefined) this.seekTo(startAtS);
    this.start();
  }

  pause(): void {
    const { track } = this.state;
    if (!track) return;
    this.cancelReconnect();
    this.deps.native.pause();
    this.expecting = "paused";
    this.settlePaused(track);
  }

  toggle(track: PlayerTrack): void {
    if (this.state.track?.id === track.id && this.state.playing) this.pause();
    else this.play(track);
  }

  /** jumps there. for live, seconds since the stream started, and near the live edge it goes live. */
  seekTo(seconds: number): void {
    const { track, durationS } = this.state;
    if (!track) return;
    if (track.live) {
      this.seekLive(track, seconds);
      return;
    }
    const target = Math.max(0, durationS > 0 ? Math.min(seconds, durationS) : seconds);
    if (this.startAtS === null) this.deps.native.seekTo(target);
    else this.startAtS = target;
    this.set({ positionS: target });
    this.savePlace(target, true);
  }

  seekBy(seconds: number): void {
    const { track, positionS } = this.state;
    if (!track) return;
    if (!track.live) {
      this.seekTo(positionS + seconds);
      return;
    }
    // from live, count from what's actually being heard
    const edge = liveEdgeS(track, this.deps.now());
    const from = this.livePlaceS() ?? (edge === null ? null : edge - LIVE_LISTENER_LAG_S);
    if (from !== null) this.seekTo(from + seconds);
  }

  /** back to the live edge, playing. */
  goLive(): void {
    const { track } = this.state;
    if (!track?.live) return;
    this.cancelReconnect();
    this.connectLive(track, null);
  }

  /** done listening: unloads it and takes the controls off the lock screen. */
  stop(): void {
    this.cancelReconnect();
    this.hangUp();
    this.followWith = null;
    this.startAtS = null;
    this.liveAtS = null;
    this.set(IDLE);
  }

  /** pauses it after this long. null turns the timer off. */
  setSleepTimer(ms: number | null): void {
    this.set({ sleepAtMs: ms === null ? null : this.deps.now() + ms });
  }

  /** the loaded track's title or cover changed, like the live set getting a name. the url isn't touched. */
  updateTrack(track: PlayerTrack): void {
    const current = this.state.track;
    if (current?.id !== track.id) return;
    if (current.title === track.title && current.subtitle === track.subtitle && current.artSrc === track.artSrc) return;
    this.set({ track });
    this.showOnLockScreen(track);
  }

  /** back online is the moment to try, not whenever the next retry's due. */
  onOnline(): void {
    if (this.attempt > 0) this.reconnect();
  }

  /** the app's back on screen: catches up on anything a held-back timer missed. */
  onForeground(): void {
    if (this.attempt > 0) this.reconnect();
    if (this.pausedLiveAtMs !== null && this.deps.now() - this.pausedLiveAtMs >= LIVE_HANG_UP_MS) this.hangUp();
  }

  private set(change: Partial<PlayerState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private start(): void {
    this.clearHangUp();
    this.deps.native.play();
    this.expecting = "playing";
    this.set({ playing: true, loading: true, error: null });
    this.watchForStall();
  }

  private load(uri: string): void {
    this.reported = false;
    this.connected = true;
    this.deps.native.load(uri);
  }

  /** leaves it be if it's already up: android won't always let the controls restart from the background. */
  private showOnLockScreen(track: PlayerTrack | null): void {
    if (track === this.onLockScreen) return;
    this.onLockScreen = track;
    this.deps.native.showOnLockScreen(track);
  }

  private connectLive(track: PlayerTrack, atS: number | null): void {
    this.liveAtS = atS;
    this.startAtS = null;
    // the time makes it a fresh url, so nothing hands back an old buffer
    const at = atS === null ? "" : `&${DJ_LIVE_AT_PARAM}=${Math.floor(atS)}`;
    this.load(`${track.src}&t=${this.deps.now()}${at}`);
    this.showOnLockScreen(track);
    this.set({ positionS: atS ?? 0, durationS: 0, rewound: atS !== null });
    this.start();
  }

  private connectSet(track: PlayerTrack, atS: number | null): void {
    this.liveAtS = null;
    this.startAtS = atS;
    this.lastSavedS = null;
    this.load(track.src);
    this.showOnLockScreen(track);
    this.set({ positionS: atS ?? 0, durationS: 0, rewound: false });
    this.start();
  }

  /** where a rewound live stream is, or null when it's live. */
  private livePlaceS(): number | null {
    if (this.liveAtS === null) return null;
    return this.liveAtS + (this.connected ? this.deps.native.currentTime : 0);
  }

  private seekLive(track: PlayerTrack, seconds: number): void {
    if (track.liveStartedMs === null) return;
    const atS = liveSeekTarget(track, seconds, this.deps.now());
    if (this.state.playing) {
      // already live and asked for live: reconnecting would only cause a gap
      if (atS === null && this.liveAtS === null) return;
      this.cancelReconnect();
      this.connectLive(track, atS);
      return;
    }
    // paused: just move where it picks up
    this.hangUp();
    this.liveAtS = atS;
    this.set({ positionS: atS ?? 0, rewound: atS !== null });
  }

  private settlePaused(track: PlayerTrack): void {
    this.clearTimers();
    this.set({ playing: false, loading: false, reconnecting: false });
    if (!track.live) {
      this.savePlace(this.state.positionS, true);
      return;
    }
    this.pausedLiveAtMs = this.deps.now();
    this.hangUpTimer = setTimeout(() => this.hangUp(), LIVE_HANG_UP_MS);
  }

  /** drops the connection, keeping a rewound stream's place for next time. */
  private hangUp(): void {
    this.clearHangUp();
    this.liveAtS = this.livePlaceS();
    this.connected = false;
    this.expecting = null;
    this.deps.native.pause();
    this.deps.native.load(null);
    this.showOnLockScreen(null);
  }

  private onStatus(status: NativeStatus): void {
    const { track } = this.state;
    if (!track || !this.connected) return;
    if (status.error === null && !status.didJustFinish) this.reported = true;
    else if (!this.reported) return;

    if (status.error !== null) {
      this.onFailure(track);
      return;
    }
    if (status.didJustFinish) {
      this.onEnded(track);
      return;
    }
    if (status.isLoaded && this.startAtS !== null) {
      this.deps.native.seekTo(this.startAtS);
      this.startAtS = null;
      return;
    }
    if (this.checkSleep()) return;
    this.followNative(track, status);
  }

  private followNative(track: PlayerTrack, status: NativeStatus): void {
    const isPlaying = status.playing && !status.isBuffering;
    if (this.expecting === "paused") {
      if (!status.playing) this.expecting = null;
      return;
    }
    if (isPlaying && !this.state.playing) {
      // someone pressed play on the lock screen, or a phone call ended
      this.play(track);
      return;
    }
    if (isPlaying) {
      this.onPlaying(status);
      return;
    }
    if (!this.state.playing) return;
    if (status.isBuffering || this.expecting === "playing") {
      if (!this.state.loading) this.set({ loading: true });
      if (this.stallTimer === null && this.retryTimer === null) this.watchForStall();
      return;
    }
    if (status.isLoaded) this.settlePaused(track);
  }

  private onPlaying(status: NativeStatus): void {
    this.expecting = null;
    this.hasPlayed = true;
    this.attempt = 0;
    this.clearTimers();
    const positionS = this.livePlaceS() ?? this.deps.native.currentTime;
    const durationS = this.state.track?.live ? 0 : status.duration || 0;
    this.set({ loading: false, reconnecting: false, error: null, positionS, durationS });
    this.savePlace(positionS, false);
  }

  private onEnded(track: PlayerTrack): void {
    // an endless stream ending is the connection dropping, or the set ending, which the retries find out
    if (track.live && this.state.playing) {
      this.onFailure(track);
      return;
    }
    this.savePlace(this.state.durationS, true);
    const next = this.followWith?.(track.id);
    if (next) {
      this.play(next.track, next.startAtS, this.followWith ?? undefined);
      return;
    }
    this.hangUp();
    this.set({ playing: false, loading: false, positionS: 0 });
  }

  /** a drop while it was playing gets it back; never getting going is just an error. */
  private onFailure(track: PlayerTrack): void {
    if (!this.state.playing) {
      this.hangUp();
      return;
    }
    if (this.hasPlayed || this.attempt > 0) {
      this.onLost(track);
      return;
    }
    this.giveUp(`couldn't play ${describe(track)}. check your connection, or try again in a bit.`);
  }

  private onLost(track: PlayerTrack): void {
    if (this.retryTimer !== null) return;
    this.clearTimers();
    if (this.attempt === 0) this.lostAtS = track.live ? this.livePlaceS() : (this.startAtS ?? this.state.positionS);
    if (this.attempt >= RECONNECT_DELAYS_MS.length) {
      this.giveUp(`lost the connection to ${describe(track)} and couldn't get it back. check your connection, then press play.`);
      return;
    }
    const delayMs = RECONNECT_DELAYS_MS[this.attempt];
    this.attempt += 1;
    this.set({ reconnecting: true, loading: true });
    if (!this.deps.isForeground()) {
      this.reconnect();
      return;
    }
    this.retryTimer = setTimeout(() => this.reconnect(), delayMs);
  }

  private reconnect(): void {
    this.clearTimers();
    const { track, playing } = this.state;
    if (!track || !playing) return;
    if (track.live) this.connectLive(track, this.lostAtS);
    else this.connectSet(track, this.lostAtS);
  }

  private giveUp(error: string): void {
    this.cancelReconnect();
    const placeS = this.state.positionS;
    this.hangUp();
    this.set({ playing: false, loading: false, positionS: placeS, error });
  }

  private watchForStall(): void {
    if (this.stallTimer !== null) clearTimeout(this.stallTimer);
    this.stallTimer = setTimeout(() => {
      this.stallTimer = null;
      const { track, playing } = this.state;
      // a slow first load gets as long as it needs
      if (track && playing && (this.hasPlayed || this.attempt > 0)) this.onLost(track);
    }, STALL_TIMEOUT_MS);
  }

  /** checked as it plays rather than on a timer, so it works with the screen off. */
  private checkSleep(): boolean {
    const { sleepAtMs, playing } = this.state;
    if (sleepAtMs === null || !playing || this.deps.now() < sleepAtMs) return false;
    this.set({ sleepAtMs: null });
    this.pause();
    return true;
  }

  private savePlace(positionS: number, always: boolean): void {
    const { track, durationS } = this.state;
    if (!track || track.live || durationS <= 0) return;
    if (!always && this.lastSavedS !== null && Math.abs(positionS - this.lastSavedS) < SAVE_POSITION_EVERY_S) return;
    this.lastSavedS = positionS;
    this.positions = withPosition(this.positions, track.id, positionS, durationS, this.deps.now());
    this.deps.savePositions(this.positions);
  }

  private cancelReconnect(): void {
    this.clearTimers();
    this.attempt = 0;
    if (this.state.reconnecting) this.set({ reconnecting: false });
  }

  private clearTimers(): void {
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    if (this.stallTimer !== null) clearTimeout(this.stallTimer);
    this.retryTimer = null;
    this.stallTimer = null;
  }

  private clearHangUp(): void {
    if (this.hangUpTimer !== null) clearTimeout(this.hangUpTimer);
    this.hangUpTimer = null;
    this.pausedLiveAtMs = null;
  }
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { DJ_LIVE_AT_PARAM, type PlayerTrack } from "@/app/opium-den/djApi";
import { showCastPicker, watchCastTargets } from "./castTarget";
import { loadSetPosition, saveSetPosition } from "./setPositions";

/** what to play when a track ends, and from where. null stops there. */
export type FollowWith = (endedTrackId: string) => { track: PlayerTrack; startAtS: number } | null;

/** what useAudioPlayer hands back. */
export type AudioPlayer = {
  /** what's loaded, null before anything's been played. */
  track: PlayerTrack | null;
  /** playing or about to (pressed play and it's loading). */
  playing: boolean;
  /** waiting on the network. */
  loading: boolean;
  /**
   * where playback is. for the live stream played from earlier on (rewound), seconds since
   * the stream started; at the live edge it means nothing, use livePositionS.
   */
  currentTimeS: number;
  /** 0 until it's known, and for the live stream. */
  durationS: number;
  /** the live stream is playing (or paused) from earlier on in the set, not live. */
  rewound: boolean;
  /** 0 to 1. */
  volume: number;
  muted: boolean;
  /** why the last play failed, null when things are fine. */
  error: string | null;
  /** lost the connection mid-play and trying to get it back. */
  reconnecting: boolean;
  /** there's an AirPlay or Cast target around to send the audio to. */
  castAvailable: boolean;
  /**
   * plays a track from the start (or a set from where this browser left off), or resumes it
   * if it's the one loaded. with startAtS it plays from there instead, even for a track
   * that's just loading. for the live stream
   * that's seconds since it started (near the live edge it just plays live), and resuming
   * it picks up where it was paused if it was rewound, or else live. followWith keeps
   * something coming on after it ends, until a different track's played.
   */
  play: (track: PlayerTrack, startAtS?: number, followWith?: FollowWith) => void;
  /** something comes on after this track (play's followWith). */
  following: boolean;
  pause: () => void;
  /** play if it's paused or a different track, pause if it's this one playing. */
  toggle: (track: PlayerTrack) => void;
  /** jumps there. for the live stream, seconds since it started; near the live edge it goes live. */
  seekTo: (seconds: number) => void;
  /** jumps by this many seconds, either way. */
  seekBy: (seconds: number) => void;
  /** for a rewound live stream: back to the live edge, playing. */
  goLive: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  /** the songs playing in order, the loaded one among them. empty for a set or the stream. */
  queue: PlayerTrack[];
  /** plays a list of songs in order, starting from one of them. */
  playQueue: (tracks: PlayerTrack[], startIndex: number) => void;
  /** the next song in the queue, if there is one. */
  next: () => void;
  /** back to the start of the song, or the one before when it's only just started. */
  previous: () => void;
  /** done listening: stops, unloads, and clears the track, so the bar and lock screen controls go away. */
  stop: () => void;
  /** opens the browser's list of AirPlay or Cast targets. */
  pickCastTarget: () => void;
};

/** how far the skip buttons jump, on the page and on the lock screen. */
export const SKIP_BACK_S = 15;
export const SKIP_FORWARD_S = 30;

// what the lock screen and notification controls show next to the title
const MEDIA_SESSION_ARTIST = "Opium Den";
// the site's icon, for anything without its own cover
const FALLBACK_ARTWORK = { src: "/images/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" };
const DEFAULT_VOLUME = 1;
// every lock screen control this sets up, so stopping can take them all back off
const MEDIA_SESSION_ACTIONS: MediaSessionAction[] = [
  "play",
  "pause",
  "seekto",
  "seekbackward",
  "seekforward",
  "nexttrack",
  "previoustrack",
];
// "previous" this far into a song goes back to its start instead
const RESTART_AFTER_S = 3;
// listeners hear the live relay about this far behind the decks (the backend's LISTENER_LAG_S),
// so going back from live counts from here, not from the edge
const LIVE_LISTENER_LAG_S = 8;
// a seek to within this much of what live sounds like just goes live
const LIVE_SNAP_S = 5;
const MS_PER_S = 1000;
// after losing the connection mid-play, each retry waits this long; past the last it gives up
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000];
// waiting on data this long mid-play counts as lost: a phone switching networks often just hangs
const STALL_TIMEOUT_MS = 10000;
// how often a playing set's place is saved for next time
const SAVE_POSITION_EVERY_S = 10;

/**
 * what a track's called in error messages.
 *
 * @param {PlayerTrack | null} track - the track.
 * @returns {string} like "the live stream" or "\"sunday set\"".
 */
function describeTrack(track: PlayerTrack | null): string {
  return track?.live ? "the live stream" : `"${track?.title ?? "this set"}"`;
}

/**
 * how far the live stream's set has got: its live edge, in seconds since it started.
 *
 * @param {PlayerTrack} track - the live stream.
 * @param {number} nowMs - now.
 * @returns {number | null} the edge, or null for a recorded set or when the start's unknown.
 */
export function liveEdgeS(track: PlayerTrack, nowMs: number): number | null {
  if (!track.live || track.liveStartedMs === null) return null;
  return Math.max(0, (nowMs - track.liveStartedMs) / MS_PER_S);
}

/**
 * where in the live set the player is, for a seek bar: where it's rewound to, or the
 * live edge.
 *
 * @param {AudioPlayer} player - the shared player, with a live stream loaded.
 * @param {number} nowMs - now.
 * @returns {number | null} seconds since the stream started, null when it's not a live stream with a known start.
 */
export function livePositionS(player: AudioPlayer, nowMs: number): number | null {
  if (!player.track) return null;
  const edge = liveEdgeS(player.track, nowMs);
  if (edge === null) return null;
  return player.rewound ? Math.min(player.currentTimeS, edge) : edge;
}

/**
 * where a seek in the live stream should play from.
 *
 * @param {PlayerTrack} track - the live stream.
 * @param {number} seconds - where it was asked to go, since the stream started.
 * @returns {number | null} seconds to play the recording from, or null to play live (near the edge, or the start's unknown).
 */
function liveSeekTarget(track: PlayerTrack, seconds: number): number | null {
  const edge = liveEdgeS(track, Date.now());
  if (edge === null) return null;
  const target = Math.max(0, seconds);
  return target >= edge - LIVE_LISTENER_LAG_S - LIVE_SNAP_S ? null : target;
}

/**
 * takes the title and controls off the lock screen, once nothing's loaded.
 *
 * Side effects: clears navigator.mediaSession's metadata and action handlers.
 */
function clearMediaSession(): void {
  navigator.mediaSession.metadata = null;
  MEDIA_SESSION_ACTIONS.forEach((action) => navigator.mediaSession.setActionHandler(action, null));
}

/**
 * a fresh url for the live stream. reconnecting with the same url can get the browser's
 * stale buffer back instead of what's playing now.
 *
 * @param {string} src - the live stream url.
 * @returns {string} the url with a cache-busting query.
 */
function liveEdgeUrl(src: string): string {
  return `${src}${src.includes("?") ? "&" : "?"}t=${Date.now()}`;
}

/**
 * the live stream's url, live or from earlier on in the set.
 *
 * @param {string} src - the live stream url.
 * @param {number | null} atS - seconds since it started to play from, null for live.
 * @returns {string} a fresh url (liveEdgeUrl) for it.
 */
function liveStreamUrl(src: string, atS: number | null): string {
  const url = liveEdgeUrl(src);
  return atS === null ? url : `${url}&${DJ_LIVE_AT_PARAM}=${Math.floor(atS)}`;
}

/**
 * hangs up on whatever the element is loading, so a paused live stream stops downloading.
 *
 * @param {HTMLAudioElement} audio - the player's element.
 */
function unloadAudio(audio: HTMLAudioElement): void {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

/**
 * one audio element shared by the whole site, so starting a set stops the live stream
 * and the player bar always shows what's actually playing. it isn't in the page, so it
 * keeps going through client-side navigation, a backgrounded tab and a locked phone.
 *
 * the live stream can be played from earlier on in the set: the pi serves its recording
 * from there and keeps up with it as it grows (GET /dj/live?at_s=), so it stays that far
 * behind until you go back to live. pausing the live stream hangs up instead of buffering
 * in the background; playing it again reconnects where it was if it was rewound, or else
 * at the live edge. hooks into the media session so phones show the title, play/pause,
 * skip back/forward and (for sets) a scrubber on the lock screen.
 *
 * losing the connection mid-play (a phone hopping between wifi and cellular: an error, the
 * stream cutting off, or a 10 s stall) reconnects on its own, a few times with a growing
 * wait, picking up where it was (the live edge if it was live). coming back online retries
 * straight away. a set's place is saved in this browser as it plays (setPositions.ts), so
 * playing it again later picks up there. it also watches for AirPlay and Cast targets.
 *
 * @returns {AudioPlayer} state and controls.
 */
export function useAudioPlayer(): AudioPlayer {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [track, setTrack] = useState<PlayerTrack | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentTimeS, setCurrentTimeS] = useState(0);
  const [durationS, setDurationS] = useState(0);
  const [volume, setVolumeState] = useState(DEFAULT_VOLUME);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // the handlers below read it without re-subscribing every time it changes
  const trackRef = useRef<PlayerTrack | null>(null);
  // where a freshly loaded set should start: a new file can't seek until its metadata's in
  const startAtRef = useRef<number | null>(null);
  // a rewound live stream's place: where in the set its connection started (seconds since
  // the stream started), or while it's paused, where to pick up. null when it's live
  const liveAtRef = useRef<number | null>(null);
  const [rewound, setRewound] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [castAvailable, setCastAvailable] = useState(false);
  // meant to be playing: pressed play and hasn't paused, stopped or reached the end
  const wantPlayingRef = useRef(false);
  // it got going since the last press of play, so a failure now is a lost connection, not a bad start
  const hasPlayedRef = useRef(false);
  // how many reconnects have been tried since it was lost, 0 when it isn't
  const attemptRef = useRef(0);
  // where to pick up after losing it: a set's time, a rewound stream's place, or null for live
  const lostAtRef = useRef<number | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // the element's handlers are set up once, so they reach the latest reconnect through this
  const onLostRef = useRef<() => void>(() => undefined);
  const [queue, setQueueState] = useState<PlayerTrack[]>([]);
  const queueRef = useRef<PlayerTrack[]>([]);
  // moves on when a track ends; false when nothing comes after it
  const onSongEndRef = useRef<() => boolean>(() => false);
  const followRef = useRef<FollowWith | null>(null);
  const [following, setFollowing] = useState(false);

  const setQueue = useCallback((tracks: PlayerTrack[]) => {
    queueRef.current = tracks;
    setQueueState(tracks);
  }, []);

  const setFollow = useCallback((followWith: FollowWith | null) => {
    followRef.current = followWith;
    setFollowing(followWith !== null);
  }, []);

  const setLiveAt = useCallback((atS: number | null) => {
    liveAtRef.current = atS;
    setRewound(atS !== null);
  }, []);

  const clearTimers = useCallback(() => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
    retryTimerRef.current = null;
    stallTimerRef.current = null;
  }, []);

  const cancelReconnect = useCallback(() => {
    clearTimers();
    attemptRef.current = 0;
    setReconnecting(false);
  }, [clearTimers]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audioRef.current = audio;

    // a failure counts as a lost connection only once it was playing (or while getting it back)
    const lostConnection = () => wantPlayingRef.current && (hasPlayedRef.current || attemptRef.current > 0);
    const onPlaying = () => {
      setPlaying(true);
      setLoading(false);
      hasPlayedRef.current = true;
      if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
      attemptRef.current = 0;
      setReconnecting(false);
    };
    const onPause = () => setPlaying(false);
    const onWaiting = () => {
      setLoading(true);
      if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
      stallTimerRef.current = setTimeout(() => {
        if (lostConnection()) onLostRef.current();
      }, STALL_TIMEOUT_MS);
    };
    // a rewound live stream's element counts from where its connection started
    const onTime = () => setCurrentTimeS((liveAtRef.current ?? 0) + audio.currentTime);
    const onDuration = () => setDurationS(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onMetadata = () => {
      const startAt = startAtRef.current;
      if (startAt === null) return;
      startAtRef.current = null;
      audio.currentTime = startAt;
    };
    const onVolume = () => {
      setVolumeState(audio.volume);
      setMuted(audio.muted);
    };
    const onEnded = () => {
      // an endless stream ending mid-play is the connection dropping (or the set ending,
      // which the retries find out)
      if (trackRef.current?.live && lostConnection()) {
        onLostRef.current();
        return;
      }
      // straight from this event, or a locked phone won't let the next song start
      if (onSongEndRef.current()) return;
      wantPlayingRef.current = false;
      setPlaying(false);
      setLoading(false);
    };
    const onError = () => {
      // removing the src on pause fires an error too; only a loaded track's failure counts
      if (!audio.getAttribute("src")) return;
      if (lostConnection()) {
        onLostRef.current();
        return;
      }
      wantPlayingRef.current = false;
      setPlaying(false);
      setLoading(false);
      setError(`couldn't play ${describeTrack(trackRef.current)}. the pi might be down or the stream just ended, so try again in a bit.`);
    };

    const listeners: [string, () => void][] = [
      ["playing", onPlaying],
      ["pause", onPause],
      ["waiting", onWaiting],
      ["timeupdate", onTime],
      ["durationchange", onDuration],
      ["loadedmetadata", onMetadata],
      ["volumechange", onVolume],
      ["ended", onEnded],
      ["error", onError],
    ];
    listeners.forEach(([name, handler]) => audio.addEventListener(name, handler));
    const stopWatchingCast = watchCastTargets(audio, setCastAvailable);
    return () => {
      listeners.forEach(([name, handler]) => audio.removeEventListener(name, handler));
      stopWatchingCast();
      clearTimers();
      unloadAudio(audio);
      audioRef.current = null;
    };
  }, [clearTimers]);

  const startPlayback = useCallback((audio: HTMLAudioElement) => {
    setError(null);
    setLoading(true);
    setPlaying(true);
    wantPlayingRef.current = true;
    audio.play().catch((err: DOMException) => {
      // a newer play or pause interrupting this one isn't a failure
      if (err.name === "AbortError") return;
      // a reconnect that can't load yet rejects too, but its error event already lines up the next try
      if (err.name === "NotSupportedError" && attemptRef.current > 0) return;
      wantPlayingRef.current = false;
      setReconnecting(false);
      setPlaying(false);
      setLoading(false);
      setError(`couldn't start playback (${err.message}). tap play again.`);
    });
  }, []);

  const connectLive = useCallback(
    (audio: HTMLAudioElement, next: PlayerTrack, atS: number | null) => {
      setLiveAt(atS);
      // a set that was still loading mustn't seek the stream once its metadata's in
      startAtRef.current = null;
      audio.src = liveStreamUrl(next.src, atS);
      setCurrentTimeS(atS ?? 0);
      setDurationS(0);
      startPlayback(audio);
    },
    [setLiveAt, startPlayback]
  );

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    wantPlayingRef.current = false;
    cancelReconnect();
    if (trackRef.current?.live) {
      // a rewound stream picks up from here; the element's clock resets once it's unloaded
      if (liveAtRef.current !== null) setLiveAt(liveAtRef.current + audio.currentTime);
      unloadAudio(audio);
      setPlaying(false);
      setLoading(false);
      return;
    }
    audio.pause();
  }, [setLiveAt, cancelReconnect]);

  const seekLive = useCallback(
    (audio: HTMLAudioElement, current: PlayerTrack, seconds: number) => {
      if (current.liveStartedMs === null) return;
      const atS = liveSeekTarget(current, seconds);
      const connected = Boolean(audio.getAttribute("src"));
      // already live and asked for live: reconnecting would only cause a gap
      if (atS === null && liveAtRef.current === null && connected) return;
      if (connected) {
        connectLive(audio, current, atS);
        return;
      }
      // paused: just move where it picks up
      setLiveAt(atS);
      setCurrentTimeS(atS ?? 0);
    },
    [connectLive, setLiveAt]
  );

  const seekTo = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      const current = trackRef.current;
      if (!audio || !current) return;
      if (current.live) {
        seekLive(audio, current, seconds);
        return;
      }
      const end = Number.isFinite(audio.duration) ? audio.duration : seconds;
      audio.currentTime = Math.min(Math.max(seconds, 0), end);
      setCurrentTimeS(audio.currentTime);
    },
    [seekLive]
  );

  const play = useCallback(
    (next: PlayerTrack, startAtS?: number, followWith?: FollowWith) => {
      const audio = audioRef.current;
      if (!audio) return;
      const sameTrack = trackRef.current?.id === next.id;
      trackRef.current = next;
      setTrack(next);
      if (followWith || !sameTrack) setFollow(followWith ?? null);
      if (!queueRef.current.some((queued) => queued.id === next.id)) setQueue([]);
      cancelReconnect();
      hasPlayedRef.current = false;
      if (next.live) {
        // a rewound stream carries on from where it's got to (paused, the element's clock is back at 0)
        const resumeAt = sameTrack && liveAtRef.current !== null ? liveAtRef.current + audio.currentTime : null;
        connectLive(audio, next, startAtS === undefined ? resumeAt : liveSeekTarget(next, startAtS));
        return;
      }
      if (!sameTrack || !audio.getAttribute("src")) {
        // a set loaded fresh picks up where this browser left off
        const startAt = startAtS ?? loadSetPosition(next.id);
        setLiveAt(null);
        audio.src = next.src;
        startAtRef.current = startAt;
        setCurrentTimeS(startAt ?? 0);
        setDurationS(0);
      } else if (startAtS !== undefined) {
        seekTo(startAtS);
      }
      startPlayback(audio);
    },
    [startPlayback, seekTo, connectLive, setLiveAt, cancelReconnect, setQueue, setFollow]
  );

  const playQueue = useCallback(
    (tracks: PlayerTrack[], startIndex: number) => {
      setQueue(tracks);
      play(tracks[startIndex], 0);
    },
    [setQueue, play]
  );

  const playNeighbour = useCallback(
    (offset: 1 | -1): boolean => {
      const index = queueRef.current.findIndex((queued) => queued.id === trackRef.current?.id);
      const neighbour = index < 0 ? undefined : queueRef.current[index + offset];
      if (!neighbour) return false;
      play(neighbour, 0);
      return true;
    },
    [play]
  );

  useEffect(() => {
    onSongEndRef.current = () => {
      const followWith = followRef.current;
      const ended = trackRef.current;
      const following = followWith && ended ? followWith(ended.id) : null;
      if (!followWith || !following) return playNeighbour(1);
      play(following.track, following.startAtS, followWith);
      return true;
    };
  }, [playNeighbour, play]);

  const next = useCallback(() => {
    playNeighbour(1);
  }, [playNeighbour]);

  const previous = useCallback(() => {
    const restart = (audioRef.current?.currentTime ?? 0) > RESTART_AFTER_S;
    if (restart || !playNeighbour(-1)) seekTo(0);
  }, [playNeighbour, seekTo]);

  const goLive = useCallback(() => {
    const audio = audioRef.current;
    const current = trackRef.current;
    if (!audio || !current?.live) return;
    cancelReconnect();
    connectLive(audio, current, null);
  }, [connectLive, cancelReconnect]);

  const reconnectNow = useCallback(() => {
    clearTimers();
    const audio = audioRef.current;
    const current = trackRef.current;
    if (!audio || !current || !wantPlayingRef.current) return;
    if (current.live) {
      connectLive(audio, current, lostAtRef.current);
      return;
    }
    audio.src = current.src;
    startAtRef.current = lostAtRef.current;
    startPlayback(audio);
  }, [clearTimers, connectLive, startPlayback]);

  const handleLost = useCallback(() => {
    const audio = audioRef.current;
    const current = trackRef.current;
    if (!audio || !current) return;
    clearTimers();
    const attempt = attemptRef.current;
    if (attempt === 0) {
      const rewoundAt = liveAtRef.current === null ? null : liveAtRef.current + audio.currentTime;
      lostAtRef.current = current.live ? rewoundAt : audio.currentTime;
    }
    if (attempt >= RECONNECT_DELAYS_MS.length) {
      wantPlayingRef.current = false;
      attemptRef.current = 0;
      setReconnecting(false);
      setPlaying(false);
      setLoading(false);
      setError(`lost the connection to ${describeTrack(current)} and couldn't get it back. check your connection, then press play.`);
      return;
    }
    attemptRef.current = attempt + 1;
    setReconnecting(true);
    setLoading(true);
    retryTimerRef.current = setTimeout(reconnectNow, RECONNECT_DELAYS_MS[attempt]);
  }, [clearTimers, reconnectNow]);

  useEffect(() => {
    onLostRef.current = handleLost;
  }, [handleLost]);

  // back online is the moment to try, not whenever the next retry's due
  useEffect(() => {
    const onOnline = () => {
      if (attemptRef.current > 0) reconnectNow();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [reconnectNow]);

  const toggle = useCallback(
    (next: PlayerTrack) => {
      if (trackRef.current?.id === next.id && playing) pause();
      else play(next);
    },
    [playing, pause, play]
  );

  const seekBy = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      const current = trackRef.current;
      if (!audio || !current) return;
      if (!current.live) {
        seekTo(audio.currentTime + seconds);
        return;
      }
      if (liveAtRef.current !== null) {
        seekTo(liveAtRef.current + audio.currentTime + seconds);
        return;
      }
      // from live, count from what's actually being heard
      const edge = liveEdgeS(current, Date.now());
      if (edge !== null) seekTo(edge - LIVE_LISTENER_LAG_S + seconds);
    },
    [seekTo]
  );

  const setVolume = useCallback((next: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = Math.min(Math.max(next, 0), 1);
    audio.muted = next === 0;
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (audio) audio.muted = !audio.muted;
  }, []);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    wantPlayingRef.current = false;
    cancelReconnect();
    // with the src gone, the error this fires is ignored (see onError)
    if (audio) unloadAudio(audio);
    trackRef.current = null;
    startAtRef.current = null;
    setLiveAt(null);
    setQueue([]);
    setFollow(null);
    setTrack(null);
    setPlaying(false);
    setLoading(false);
    setCurrentTimeS(0);
    setDurationS(0);
    setError(null);
  }, [setLiveAt, cancelReconnect, setQueue, setFollow]);

  const pickCastTarget = useCallback(() => {
    if (audioRef.current) showCastPicker(audioRef.current);
  }, []);

  // saves a playing set's place every so often, and wherever it's paused or seeked to
  const lastSavedRef = useRef<number | null>(null);
  useEffect(() => {
    if (!track || track.live || track.songId !== undefined || durationS <= 0) return;
    const last = lastSavedRef.current;
    if (playing && last !== null && Math.abs(currentTimeS - last) < SAVE_POSITION_EVERY_S) return;
    lastSavedRef.current = currentTimeS;
    saveSetPosition(track.id, currentTimeS, durationS);
  }, [track, playing, currentTimeS, durationS]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    if (!track) {
      clearMediaSession();
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.songId === undefined ? MEDIA_SESSION_ARTIST : track.subtitle,
      album: track.songId === undefined ? track.subtitle : MEDIA_SESSION_ARTIST,
      artwork: [track.artSrc ? { src: track.artSrc } : FALLBACK_ARTWORK],
    });
    navigator.mediaSession.setActionHandler("play", () => play(track));
    navigator.mediaSession.setActionHandler("pause", pause);
    navigator.mediaSession.setActionHandler(
      "seekto",
      track.live ? null : (details) => seekTo(details.seekTime ?? 0)
    );
    // the live stream skips too (back into its recording), once it's known when it started
    // songs get next and previous instead: iphones only have room for one pair
    const isSong = track.songId !== undefined;
    const canSkip = !isSong && (!track.live || track.liveStartedMs !== null);
    navigator.mediaSession.setActionHandler("nexttrack", isSong ? next : null);
    navigator.mediaSession.setActionHandler("previoustrack", isSong ? previous : null);
    navigator.mediaSession.setActionHandler(
      "seekbackward",
      canSkip ? (details) => seekBy(-(details.seekOffset ?? SKIP_BACK_S)) : null
    );
    navigator.mediaSession.setActionHandler(
      "seekforward",
      canSkip ? (details) => seekBy(details.seekOffset ?? SKIP_FORWARD_S) : null
    );
  }, [track, play, pause, seekTo, seekBy, next, previous]);

  // keeps the lock screen's scrubber in step. only once the length's known, since the
  // browser throws on a position past the end, and never for the stream
  useEffect(() => {
    if (!track || track.live || durationS <= 0 || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: durationS,
        position: Math.min(currentTimeS, durationS),
        playbackRate: 1,
      });
    } catch (err) {
      console.warn("couldn't update the lock screen's position, it'll just show without a scrubber", err);
    }
  }, [track, durationS, currentTimeS]);

  return {
    track,
    playing,
    loading,
    currentTimeS,
    durationS,
    rewound,
    reconnecting,
    castAvailable,
    volume,
    muted,
    error,
    play,
    following,
    pause,
    toggle,
    seekTo,
    seekBy,
    goLive,
    setVolume,
    toggleMute,
    queue,
    playQueue,
    next,
    previous,
    stop,
    pickCastTarget,
  };
}

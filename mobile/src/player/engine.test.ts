import type { PlayerTrack } from "@/app/opium-den/djApi";
import {
  LIVE_HANG_UP_MS,
  type NativeStatus,
  PlayerEngine,
  RECONNECT_DELAYS_MS,
  STALL_TIMEOUT_MS,
} from "./engine";

const START_MS = Date.UTC(2026, 11, 1, 20);
const HOUR_S = 3600;
const LIVE_FOR_S = 1000;

const SET: PlayerTrack = {
  id: "set-3",
  title: "sunday warmup",
  subtitle: "Tracepoint",
  src: "https://pi/sets/3/audio",
  live: false,
  liveRoom: null,
  liveStartedMs: null,
  href: "/set?id=3",
  artSrc: null,
};
const OTHER_SET: PlayerTrack = { ...SET, id: "set-4", src: "https://pi/sets/4/audio" };
const LIVE: PlayerTrack = {
  ...SET,
  id: "live-tracepoint",
  title: "Live from the den",
  src: "https://pi/live?room=tracepoint",
  live: true,
  liveRoom: "tracepoint",
  liveStartedMs: START_MS - LIVE_FOR_S * 1000,
};

const PLAYING: NativeStatus = { playing: true, isBuffering: false, isLoaded: true, didJustFinish: false, error: null, duration: HOUR_S };
const PAUSED: NativeStatus = { ...PLAYING, playing: false };
const BUFFERING: NativeStatus = { ...PLAYING, isBuffering: true, isLoaded: false };
const FAILED: NativeStatus = { ...PAUSED, isLoaded: false, error: "connection reset" };
const ENDED: NativeStatus = { ...PAUSED, didJustFinish: true };

function setUp(saved = {}) {
  let listener: (status: NativeStatus) => void = () => undefined;
  const phone = { foreground: true };
  const native = {
    currentTime: 0,
    uri: null as string | null,
    playing: false,
    onLockScreen: null as string | null,
    play: () => { native.playing = true; },
    pause: () => { native.playing = false; },
    load: (uri: string | null) => { native.uri = uri; native.currentTime = 0; native.loads += 1; },
    seekTo: (seconds: number) => { native.currentTime = seconds; },
    showOnLockScreen: (track: PlayerTrack | null) => { native.onLockScreen = track?.id ?? null; native.shown += 1; },
    onStatus: (next: typeof listener) => { listener = next; },
    loads: 0,
    shown: 0,
  };
  const savePositions = jest.fn();
  const engine = new PlayerEngine({
    native,
    now: () => Date.now(),
    isForeground: () => phone.foreground,
    loadPositions: () => Promise.resolve(saved),
    savePositions,
  });
  /** the player reports in, from this far into what it's playing. */
  const report = (status: NativeStatus, atS = native.currentTime) => {
    native.currentTime = atS;
    listener(status);
  };
  /** gets a track going, the way a press of play goes. */
  const playing = (track: PlayerTrack, startAtS?: number) => {
    engine.play(track, startAtS);
    report(BUFFERING);
    report(PLAYING);
    report(PLAYING);
  };
  return { engine, native, report, playing, savePositions, phone };
}

beforeEach(() => {
  jest.useFakeTimers({ now: START_MS });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("a recorded set", () => {
  it("plays from the top, then resumes where it was paused without loading again", () => {
    const { engine, native, report, playing } = setUp();
    playing(SET);
    expect(engine.getState()).toMatchObject({ playing: true, loading: false, durationS: HOUR_S });

    report(PLAYING, 40);
    engine.pause();
    expect(engine.getState()).toMatchObject({ playing: false, positionS: 40 });
    engine.play(SET);
    expect(native.loads).toBe(1);
    expect(native.playing).toBe(true);
  });

  it("picks up where it was left off last time, once it's loaded", async () => {
    const { engine, native, report } = setUp({ "set-3": { s: 600, at: 1 } });
    await Promise.resolve();
    engine.play(SET);
    expect(engine.getState().positionS).toBe(600);
    expect(native.currentTime).toBe(0);
    report(BUFFERING);
    report(PLAYING);
    expect(native.currentTime).toBe(600);
  });

  it("starts from a shared moment over the saved place", async () => {
    const { native, playing } = setUp({ "set-3": { s: 600, at: 1 } });
    await Promise.resolve();
    playing(SET, 90);
    expect(native.currentTime).toBe(90);
  });

  it("remembers its place every so often, and where it's paused", () => {
    const { engine, report, playing, savePositions } = setUp();
    playing(SET);
    savePositions.mockClear();
    report(PLAYING, 100);
    report(PLAYING, 105);
    expect(savePositions).toHaveBeenCalledTimes(1);
    engine.pause();
    expect(engine.savedPosition("set-3")).toBe(105);
  });

  it("a seek while it's still loading waits for it", () => {
    const { engine, native, report } = setUp();
    engine.play(SET, 10);
    engine.seekTo(300);
    report(PLAYING);
    expect(native.currentTime).toBe(300);
  });

  it("goes on to the next one when it's following, and stops when it isn't", () => {
    const { engine, native, report } = setUp();
    const followWith = jest.fn(() => ({ track: OTHER_SET, startAtS: 12 }));
    engine.play(SET, 0, followWith);
    report(PLAYING);
    report(PLAYING);
    report(ENDED);
    expect(engine.getState()).toMatchObject({ track: OTHER_SET, following: true, playing: true });
    report(PLAYING);
    expect(native.currentTime).toBe(12);

    engine.play(SET, 0);
    report(PLAYING);
    report(PLAYING);
    report(ENDED);
    expect(engine.getState()).toMatchObject({ playing: false, following: false });
    expect(native.onLockScreen).toBeNull();
  });
});

describe("the live stream", () => {
  it("hangs up a while after it's paused, and comes back live", () => {
    const { engine, native, playing } = setUp();
    playing(LIVE);
    const firstUrl = native.uri;
    engine.pause();
    expect(native.uri).toBe(firstUrl);
    jest.advanceTimersByTime(LIVE_HANG_UP_MS);
    expect(native.uri).toBeNull();
    expect(native.onLockScreen).toBeNull();

    engine.play(LIVE);
    expect(native.uri).not.toBe(firstUrl);
    expect(native.uri).not.toContain("at_s");
  });

  it("rewinds from what's being heard, and carries on from there after a pause", () => {
    const { engine, native, report, playing } = setUp();
    playing(LIVE);
    engine.seekBy(-92);
    expect(native.uri).toContain("at_s=900");
    expect(engine.getState()).toMatchObject({ rewound: true, positionS: 900 });

    report(PLAYING);
    report(PLAYING, 30);
    expect(engine.getState().positionS).toBe(930);
    engine.pause();
    jest.advanceTimersByTime(LIVE_HANG_UP_MS * 10);
    engine.play(LIVE);
    expect(native.uri).toContain("at_s=930");
  });

  it("goes live when it's asked for something near the edge", () => {
    const { engine, native, playing } = setUp();
    playing(LIVE, 100);
    expect(native.uri).toContain("at_s=100");
    engine.seekTo(LIVE_FOR_S - 3);
    expect(native.uri).not.toContain("at_s");
    expect(engine.getState().rewound).toBe(false);
  });

  it("doesn't reconnect for a seek to live when it's live already", () => {
    const { engine, native, playing } = setUp();
    playing(LIVE);
    engine.seekTo(LIVE_FOR_S);
    expect(native.loads).toBe(1);
  });

  it("a seek while it's paused only moves where it picks up", () => {
    const { engine, native, playing } = setUp();
    playing(LIVE);
    engine.pause();
    engine.seekTo(200);
    expect(engine.getState()).toMatchObject({ playing: false, rewound: true, positionS: 200 });
    engine.play(LIVE);
    expect(native.uri).toContain("at_s=200");
  });
});

describe("the lock screen", () => {
  it("pausing there pauses here, and live comes back at the edge", () => {
    const { engine, native, report, playing } = setUp();
    playing(LIVE);
    report(PAUSED);
    expect(engine.getState().playing).toBe(false);

    jest.setSystemTime(START_MS + 5000);
    report(PLAYING);
    expect(engine.getState().playing).toBe(true);
    expect(native.loads).toBe(2);
  });

  it("a set just carries on", () => {
    const { engine, native, report, playing } = setUp();
    playing(SET);
    report(PAUSED, 50);
    report(PLAYING, 50);
    expect(engine.getState()).toMatchObject({ playing: true });
    expect(native.loads).toBe(1);
  });

  it("a late status from before our own pause doesn't start it again", () => {
    const { engine, report, playing } = setUp();
    playing(SET);
    engine.pause();
    report(PLAYING);
    expect(engine.getState().playing).toBe(false);
    report(PAUSED);
    expect(engine.getState().playing).toBe(false);
  });
});

describe("losing the connection", () => {
  it("retries with a growing wait, back where a set was", () => {
    const { engine, native, report, playing } = setUp();
    playing(SET);
    report(PLAYING, 500);
    report(FAILED);
    expect(engine.getState()).toMatchObject({ playing: true, reconnecting: true });
    expect(native.loads).toBe(1);

    jest.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
    expect(native.loads).toBe(2);
    report(BUFFERING);
    report(FAILED);
    jest.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
    expect(native.loads).toBe(2);
    jest.advanceTimersByTime(RECONNECT_DELAYS_MS[1] - RECONNECT_DELAYS_MS[0]);
    expect(native.loads).toBe(3);

    report(BUFFERING);
    report(PLAYING);
    report(PLAYING);
    expect(native.currentTime).toBe(500);
    expect(engine.getState()).toMatchObject({ reconnecting: false, loading: false });
  });

  it("gives up after the last one, and play tries again", () => {
    const { engine, native, report, playing } = setUp();
    playing(LIVE);
    for (const delayMs of RECONNECT_DELAYS_MS) {
      report(BUFFERING);
      report(FAILED);
      jest.advanceTimersByTime(delayMs);
    }
    report(BUFFERING);
    report(FAILED);
    expect(engine.getState()).toMatchObject({ playing: false, reconnecting: false });
    expect(engine.getState().error).toContain("lost the connection");
    engine.play(LIVE);
    expect(engine.getState().error).toBeNull();
    expect(native.uri).not.toBeNull();
  });

  it("the last url's error isn't blamed on the new one", () => {
    const { engine, report, playing } = setUp();
    playing(SET);
    report(FAILED);
    jest.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
    report(FAILED);
    jest.advanceTimersByTime(RECONNECT_DELAYS_MS[1]);
    report(PLAYING);
    report(PLAYING);
    expect(engine.getState()).toMatchObject({ playing: true, reconnecting: false });
  });

  it("a stream that ends mid-play is a lost connection", () => {
    const { engine, report, playing } = setUp();
    playing(LIVE);
    report(ENDED);
    expect(engine.getState()).toMatchObject({ playing: true, reconnecting: true });
  });

  it("a long stall counts as lost, but a slow first load doesn't", () => {
    const { engine, native, report } = setUp();
    engine.play(LIVE);
    report(BUFFERING);
    jest.advanceTimersByTime(STALL_TIMEOUT_MS * 3);
    expect(engine.getState()).toMatchObject({ loading: true, reconnecting: false });

    report(PLAYING);
    report(BUFFERING);
    jest.advanceTimersByTime(STALL_TIMEOUT_MS);
    expect(engine.getState().reconnecting).toBe(true);
    jest.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
    expect(native.loads).toBe(2);
  });

  it("coming back online tries straight away", () => {
    const { engine, native, report, playing } = setUp();
    playing(LIVE);
    report(FAILED);
    engine.onOnline();
    expect(native.loads).toBe(2);
    jest.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
    expect(native.loads).toBe(2);
  });

  it("doesn't wait on a timer with the screen off", () => {
    const { native, report, playing, phone } = setUp();
    playing(LIVE);
    phone.foreground = false;
    report(FAILED);
    expect(native.loads).toBe(2);
    expect(native.shown).toBe(1);
  });

  it("failing before it ever played is just an error", () => {
    const { engine, native, report } = setUp();
    engine.play(LIVE);
    report(BUFFERING);
    report(FAILED);
    expect(engine.getState()).toMatchObject({ playing: false, reconnecting: false });
    expect(engine.getState().error).toContain("couldn't play the live stream");
    expect(native.uri).toBeNull();
  });
});

it("the sleep timer pauses it", () => {
  const { engine, report, playing } = setUp();
  playing(SET);
  engine.setSleepTimer(60000);
  jest.setSystemTime(START_MS + 59000);
  report(PLAYING);
  expect(engine.getState().playing).toBe(true);
  jest.setSystemTime(START_MS + 60000);
  report(PLAYING);
  expect(engine.getState()).toMatchObject({ playing: false, sleepAtMs: null });
});

it("stopping forgets the track and clears the lock screen", () => {
  const { engine, native, playing } = setUp();
  playing(LIVE);
  engine.stop();
  expect(engine.getState().track).toBeNull();
  expect(native).toMatchObject({ uri: null, onLockScreen: null });
});

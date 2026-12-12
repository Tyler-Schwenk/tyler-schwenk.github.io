"use client";

import { useEffect, useRef, useState } from "react";
import { DANCERS, NIGHT_SKY_BOTTOM, NIGHT_SKY_TOP } from "@/components/disco/constants";
import dancerBeats from "@/data/dancerBeats.json";
import { beatPhase, countBeat, type BeatCounter, type BpmTempo } from "./bpmAgent";
import type { BpmViewProps } from "./BpmPanel";
import DancingCat from "./DancingCat";
import { baseRate, clipBeatCount, clipBeatsPerLiveBeat, clipTimeAt, syncStep, type ClipBeat } from "./dancerSync";

const BEATS_PER_BAR = 4;
// with no beat (silence, no lock) turns run on this stand-in beat, so a bar is 8 s
const NO_BEAT_PERIOD_MS = 2_000;
const CAT_BARS = 4;
const MS_PER_S = 1000;
const MS_PER_MINUTE = 60_000;
// smaller rate changes than this aren't worth telling the video about
const MIN_RATE_CHANGE = 0.01;
// a clip with no entry (a silent source) plays at its own speed
const CLIP_BEATS: Record<string, ClipBeat | undefined> = dancerBeats;

const CLIP_DIR = "/video/disco/clips";
// the attire clips from the flier, the soul train line's wildest dancers, the kid in sunglasses, john, pulp fiction, nathan, the eiffel tower crip walk, the dog and the street viking
const CLIP_NAMES = [
  "attire1",
  "attire2",
  "attire3",
  "soul-train-yellow-suits",
  "soul-train-splits",
  "soul-train-green-shirt",
  "soul-train-purple",
  "soul-train-floor",
  "kid-dancing",
  "john",
  "pulp3",
  "pulp4",
  "nathan",
  "crip-walk",
  "dawg",
  "viking",
];

interface Turn {
  kind: "peanut" | "clip" | "cat";
  name: string;
  /** the webp or clip; the cat draws itself */
  src?: string;
}

const PEANUT_TURNS: Turn[] = DANCERS.map((dancer) => ({ kind: "peanut", name: dancer.name, src: dancer.animSrc }));
const CLIP_TURNS: Turn[] = CLIP_NAMES.map((name) => ({ kind: "clip", name, src: `${CLIP_DIR}/${name}.mp4` }));
const CAT_TURN: Turn = { kind: "cat", name: "cat" };
const TURNS: Turn[] = [...PEANUT_TURNS, ...CLIP_TURNS, CAT_TURN];

// both screens open the view together, so seeding with the minute gives them the same split
const SEED_WINDOW_MS = 60_000;

/** a seeded random 0-1 generator (mulberry32) */
function seededRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * this screen's share of the dancers: a seeded shuffle split in half, the
 * bottom screen taking one half and the top the other, so they never match
 */
function screenPool(seed: number, side: BpmViewProps["side"]): Turn[] {
  const random = seededRandom(seed);
  const shuffled = TURNS.map((turn) => ({ turn, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ turn }) => turn);
  const half = Math.ceil(shuffled.length / 2);
  return side === "primary" ? shuffled.slice(0, half) : shuffled.slice(half);
}

/** a random dancer from the pool, never the one just shown */
function randomTurn(pool: Turn[], previous: Turn | null): Turn {
  const choices = pool.filter((turn) => turn !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

/** a clip turn held on the live beat */
interface ClipSync {
  beat: ClipBeat;
  /** clip beats played per live beat: 0.5, 1 or 2 */
  perLiveBeat: number;
  /** whole beats the clip holds from its first */
  clipBeats: number;
}

/** how a clip turn follows the live beat, or null to play at its own speed (no beat heard, or a clip with none) */
function clipSync(turn: Turn, video: HTMLVideoElement | undefined, periodMs: number | null): ClipSync | null {
  const beat = CLIP_BEATS[turn.name];
  if (!beat || !video || periodMs === null || !Number.isFinite(video.duration)) return null;
  const perLiveBeat = clipBeatsPerLiveBeat(beat, MS_PER_MINUTE / periodMs);
  return { beat, perLiveBeat, clipBeats: clipBeatCount(beat, video.duration) };
}

/**
 * how many bars a dancer stays up: a clip as many whole bars as it holds (at the live
 * tempo when it's following the beat), the cat CAT_BARS, a kid one
 */
function turnBars(turn: Turn, video: HTMLVideoElement | undefined, sync: ClipSync | null, barMs: number): number {
  if (turn.kind === "cat") return CAT_BARS;
  if (sync) return Math.max(1, Math.floor(sync.clipBeats / sync.perLiveBeat / BEATS_PER_BAR));
  if (!video || !Number.isFinite(video.duration)) return 1;
  return Math.max(1, Math.floor((video.duration * MS_PER_S) / barMs));
}

/** where a clip's turn starts: its first beat, or its start with no beat */
function clipStartS(turn: Turn): number {
  return CLIP_BEATS[turn.name]?.first_beat_s ?? 0;
}

/**
 * A random dancer each turn, changing on a bar line: the peanuts kids from the
 * disco flier for a bar, 70s dance clips for as many whole bars as they hold,
 * and a cat nodding on the beat. A clip starts on its first beat and its speed
 * is steered to keep its own beat on the live one (see dancerSync.ts); the
 * next clip is cued to its first beat a turn ahead, so it starts without a seek.
 * While the remote holds the cat it's all cat, on both screens; the turns keep
 * counting underneath, so letting go picks up wherever they've got to.
 */
export default function BpmDancers({ stream, side, catHeld }: BpmViewProps) {
  const { tempoRef } = stream;
  const [pool] = useState(() => screenPool(Math.floor(Date.now() / SEED_WINDOW_MS), side));
  const [current, setCurrent] = useState(() => randomTurn(pool, null));
  const currentRef = useRef(current);
  const shown = catHeld ? CAT_TURN : current;
  const videoRefs = useRef(new Map<string, HTMLVideoElement>());

  useEffect(() => {
    // so a kid's first turn doesn't wait on their webp loading
    for (const dancer of DANCERS) new Image().src = dancer.animSrc;
  }, []);

  useEffect(() => {
    const beats: BeatCounter = { count: 0, lastPhase: null };
    let beatsLeft = BEATS_PER_BAR;
    let turnStartCount = 0;
    let sync: ClipSync | null = null;
    let lastStandInBeatMs = performance.now();
    let animationFrameId = 0;

    const cue = (turn: Turn) => {
      const video = videoRefs.current.get(turn.name);
      if (video) video.currentTime = clipStartS(turn);
      return turn;
    };
    let upcoming = cue(randomTurn(pool, currentRef.current));

    const startTurn = (periodMs: number | null) => {
      const next = upcoming;
      const video = videoRefs.current.get(next.name);
      sync = clipSync(next, video, periodMs);
      if (video) video.playbackRate = sync && periodMs ? baseRate(sync.beat, sync.perLiveBeat, MS_PER_MINUTE / periodMs) : 1;
      beatsLeft = turnBars(next, video, sync, (periodMs ?? NO_BEAT_PERIOD_MS) * BEATS_PER_BAR) * BEATS_PER_BAR;
      turnStartCount = beats.count;
      currentRef.current = next;
      setCurrent(next);
      upcoming = cue(randomTurn(pool, next));
    };

    // steers the playing clip's speed so its beat stays on the live beat
    const followBeat = (tempo: BpmTempo | null, phase: number | null) => {
      const video = videoRefs.current.get(currentRef.current.name);
      if (!sync || !video || phase === null || !tempo?.period_ms || video.paused || video.seeking) return;
      const liveBeats = beats.count - turnStartCount + phase;
      const targetS = clipTimeAt(sync.beat, sync.perLiveBeat, liveBeats, sync.clipBeats);
      const rate = baseRate(sync.beat, sync.perLiveBeat, MS_PER_MINUTE / tempo.period_ms);
      const step = syncStep(rate, targetS, video.currentTime);
      if (step.seekS !== null) video.currentTime = step.seekS;
      else if (Math.abs(step.rate - video.playbackRate) > MIN_RATE_CHANGE) video.playbackRate = step.rate;
    };

    const tick = (frameMs: number) => {
      animationFrameId = requestAnimationFrame(tick);
      const tempo = tempoRef.current;
      const phase = beatPhase(tempo, Date.now());
      const isStandInBeat = phase === null && frameMs - lastStandInBeatMs >= NO_BEAT_PERIOD_MS;
      if (isStandInBeat) lastStandInBeatMs = frameMs;
      const isNewBeat = countBeat(beats, phase) || isStandInBeat;
      if (isNewBeat) beatsLeft--;
      if (isNewBeat && beatsLeft <= 0) startTurn(phase === null ? null : (tempo?.period_ms ?? null));
      followBeat(tempo, phase);
    };
    animationFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrameId);
  }, [tempoRef, pool]);

  useEffect(() => {
    for (const [name, video] of videoRefs.current) {
      // a play cut short by the next turn rejects, which is fine
      if (name === shown.name) video.play().catch(() => {});
      else video.pause();
    }
  }, [shown]);

  return (
    <div
      className="fixed inset-0 flex items-end justify-center pb-[6%]"
      style={{ background: `linear-gradient(${NIGHT_SKY_TOP}, ${NIGHT_SKY_BOTTOM})` }}
    >
      {pool
        .filter((turn) => turn.kind === "clip")
        .map((clip) => (
          <video
            key={clip.name}
            ref={(video) => {
              if (video) videoRefs.current.set(clip.name, video);
              else videoRefs.current.delete(clip.name);
            }}
            src={clip.src}
            muted
            loop
            playsInline
            preload="auto"
            className={`absolute inset-0 h-full w-full object-contain ${clip.name === shown.name ? "" : "invisible"}`}
          />
        ))}
      {shown.kind === "cat" && <DancingCat tempoRef={tempoRef} />}
      {shown.kind === "peanut" && (
        // eslint-disable-next-line @next/next/no-img-element -- an animated webp, next/image would freeze it
        <img key={shown.name} src={shown.src} alt={shown.name} className="h-[85%] w-auto object-contain" />
      )}
    </div>
  );
}

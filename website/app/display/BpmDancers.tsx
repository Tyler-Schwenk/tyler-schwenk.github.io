"use client";

import { useEffect, useRef, useState } from "react";
import { DANCERS, NIGHT_SKY_BOTTOM, NIGHT_SKY_TOP } from "@/components/disco/constants";
import { beatPhase, countBeat, type BeatCounter } from "./bpmAgent";
import type { BpmViewProps } from "./BpmPanel";
import DancingCat from "./DancingCat";

const BEATS_PER_BAR = 4;
// a clip this many bars long or more plays from its start for as many whole bars as it holds
const MIN_LONG_CLIP_BARS = 2;
// with no beat (silence, no lock) turns run on this stand-in beat, so a bar is 8 s
const NO_BEAT_PERIOD_MS = 2_000;
const CAT_BARS = 4;
const MS_PER_S = 1000;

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
  "pulp1",
  "pulp2",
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

/** how many bars a dancer stays up: a long clip as many as it holds, the cat CAT_BARS, anyone else one */
function turnBars(turn: Turn, video: HTMLVideoElement | undefined, barMs: number): number {
  if (turn.kind === "cat") return CAT_BARS;
  if (!video || !Number.isFinite(video.duration)) return 1;
  const bars = Math.floor((video.duration * MS_PER_S) / barMs);
  return bars >= MIN_LONG_CLIP_BARS ? bars : 1;
}

/**
 * A random dancer each turn, changing on a bar line: the peanuts kids from the
 * disco flier for a bar, and 70s dance clips for as many whole bars as they
 * hold, played from their start (a clip under MIN_LONG_CLIP_BARS gets a bar
 * and carries on from where it left off), and a cat nodding on the beat.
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
    let lastStandInBeatMs = performance.now();
    let animationFrameId = 0;
    const tick = (frameMs: number) => {
      animationFrameId = requestAnimationFrame(tick);
      const tempo = tempoRef.current;
      const phase = beatPhase(tempo, Date.now());
      const isStandInBeat = phase === null && frameMs - lastStandInBeatMs >= NO_BEAT_PERIOD_MS;
      if (isStandInBeat) lastStandInBeatMs = frameMs;
      if (!countBeat(beats, phase) && !isStandInBeat) return;
      beatsLeft--;
      if (beatsLeft > 0) return;

      const next = randomTurn(pool, currentRef.current);
      const video = videoRefs.current.get(next.name);
      const beatMs = phase === null ? NO_BEAT_PERIOD_MS : (tempo?.period_ms ?? NO_BEAT_PERIOD_MS);
      const bars = turnBars(next, video, beatMs * BEATS_PER_BAR);
      if (video && bars >= MIN_LONG_CLIP_BARS) video.currentTime = 0;
      beatsLeft = bars * BEATS_PER_BAR;
      currentRef.current = next;
      setCurrent(next);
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

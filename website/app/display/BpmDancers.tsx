"use client";

import { useEffect, useRef, useState } from "react";
import { DANCERS, NIGHT_SKY_BOTTOM, NIGHT_SKY_TOP } from "@/components/disco/constants";
import { beatPhase, countBeat, type BeatCounter } from "./bpmAgent";
import type { BpmViewProps } from "./BpmPanel";

const BEATS_PER_DANCER = 4;
// with no beat (silence, no lock) the dancers still take turns, just slower
const NO_BEAT_DANCER_INTERVAL_MS = 8_000;

const CLIP_DIR = "/video/disco/clips";
// the attire clips from the flier, the soul train line's wildest dancers, the kid in sunglasses and john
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
];

interface Turn {
  kind: "peanut" | "clip";
  name: string;
  src: string;
}

const PEANUT_TURNS: Turn[] = DANCERS.map((dancer) => ({ kind: "peanut", name: dancer.name, src: dancer.animSrc }));
const CLIP_TURNS: Turn[] = CLIP_NAMES.map((name) => ({ kind: "clip", name, src: `${CLIP_DIR}/${name}.mp4` }));

const TURNS: Turn[] = [...PEANUT_TURNS, ...CLIP_TURNS];

// the top screen shows the dancer this far on from the bottom's pick, so the two never match
const SECONDARY_TURN_OFFSET = Math.floor(TURNS.length / 2);
// both screens open bpm mode together, so seeding with the minute gives them the same random picks
const SEED_WINDOW_MS = 60_000;
const SEED_MIX = 997;

/** a well mixed 32 bit hash of an integer (mulberry32's step) */
function hashInt(value: number): number {
  let t = (value + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

interface Pick {
  count: number;
  index: number;
}

/** the next random dancer, never the one just shown */
function nextPick(seed: number, previous: Pick): Pick {
  const count = previous.count + 1;
  const index = hashInt(seed * SEED_MIX + count) % TURNS.length;
  return { count, index: index === previous.index ? (index + 1) % TURNS.length : index };
}

/**
 * A random dancer every BEATS_PER_DANCER beats: the peanuts kids from the
 * disco flier and 70s dance floor clips. Clips stay loaded and pick up where
 * they left off on their next turn.
 */
export default function BpmDancers({ stream, side }: BpmViewProps) {
  const [seed] = useState(() => Math.floor(Date.now() / SEED_WINDOW_MS));
  const [pick, setPick] = useState(() => nextPick(seed, { count: 0, index: -1 }));
  const { tempoRef } = stream;
  const videoRefs = useRef(new Map<string, HTMLVideoElement>());

  useEffect(() => {
    // so a kid's first turn doesn't wait on their webp loading
    for (const dancer of DANCERS) new Image().src = dancer.animSrc;
  }, []);

  useEffect(() => {
    const beats: BeatCounter = { count: 0, lastPhase: null };
    let lastChangeMs = performance.now();
    let animationFrameId = 0;
    const tick = (frameMs: number) => {
      animationFrameId = requestAnimationFrame(tick);
      const phase = beatPhase(tempoRef.current, Date.now());
      const isNewBeat = countBeat(beats, phase);
      const isBeatDue = isNewBeat && beats.count % BEATS_PER_DANCER === 0;
      const isIdleDue = phase === null && frameMs - lastChangeMs >= NO_BEAT_DANCER_INTERVAL_MS;
      if (!isBeatDue && !isIdleDue) return;
      lastChangeMs = frameMs;
      setPick((previous) => nextPick(seed, previous));
    };
    animationFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrameId);
  }, [tempoRef, seed]);

  const offset = side === "secondary" ? SECONDARY_TURN_OFFSET : 0;
  const current = TURNS[(pick.index + offset) % TURNS.length];

  useEffect(() => {
    for (const [name, video] of videoRefs.current) {
      // a play cut short by the next turn rejects, which is fine
      if (name === current.name) video.play().catch(() => {});
      else video.pause();
    }
  }, [current]);

  return (
    <div
      className="fixed inset-0 flex items-end justify-center pb-[6%]"
      style={{ background: `linear-gradient(${NIGHT_SKY_TOP}, ${NIGHT_SKY_BOTTOM})` }}
    >
      {CLIP_TURNS.map((clip) => (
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
          className={`absolute inset-0 h-full w-full object-contain ${clip.name === current.name ? "" : "invisible"}`}
        />
      ))}
      {current.kind === "peanut" && (
        // eslint-disable-next-line @next/next/no-img-element -- an animated webp, next/image would freeze it
        <img key={current.name} src={current.src} alt={current.name} className="h-[85%] w-auto object-contain" />
      )}
    </div>
  );
}

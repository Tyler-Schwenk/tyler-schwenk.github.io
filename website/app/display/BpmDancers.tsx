"use client";

import { useEffect, useRef, useState } from "react";
import { DANCERS, NIGHT_SKY_BOTTOM, NIGHT_SKY_TOP } from "@/components/disco/constants";
import { beatPhase, countBeat, type BeatCounter } from "./bpmAgent";
import type { BpmViewProps } from "./BpmPanel";

const BEATS_PER_DANCER = 4;
// with no beat (silence, no lock) the dancers still take turns, just slower
const NO_BEAT_DANCER_INTERVAL_MS = 8_000;

const CLIP_DIR = "/video/disco/clips";
// the attire clips from the flier, the soul train line's wildest dancers, and the kid in sunglasses
const CLIP_NAMES = [
  "attire1",
  "soul-train-yellow-suits",
  "attire2",
  "soul-train-splits",
  "attire3",
  "soul-train-green-shirt",
  "soul-train-purple",
  "kid-dancing",
  "soul-train-floor",
];

interface Turn {
  kind: "peanut" | "clip";
  name: string;
  src: string;
}

const PEANUT_TURNS: Turn[] = DANCERS.map((dancer) => ({ kind: "peanut", name: dancer.name, src: dancer.animSrc }));
const CLIP_TURNS: Turn[] = CLIP_NAMES.map((name) => ({ kind: "clip", name, src: `${CLIP_DIR}/${name}.mp4` }));

// peanuts and clips take turns, so neither bunches up
const TURNS: Turn[] = Array.from({ length: Math.max(PEANUT_TURNS.length, CLIP_TURNS.length) }).flatMap((_, i) =>
  [PEANUT_TURNS[i], CLIP_TURNS[i]].filter((t) => t !== undefined)
);

// the top screen starts half way round, so the two screens never show the same dancer
const SECONDARY_TURN_OFFSET = Math.floor(TURNS.length / 2);

/**
 * Dancers taking turns, a new one every BEATS_PER_DANCER beats: the peanuts
 * kids from the disco flier and 70s dance floor clips. Clips stay loaded and
 * pick up where they left off on their next turn.
 */
export default function BpmDancers({ stream, side }: BpmViewProps) {
  const [turn, setTurn] = useState(0);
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
      setTurn((current) => current + 1);
    };
    animationFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrameId);
  }, [tempoRef]);

  const offset = side === "secondary" ? SECONDARY_TURN_OFFSET : 0;
  const current = TURNS[(turn + offset) % TURNS.length];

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

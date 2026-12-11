"use client";

import { useEffect, useState } from "react";
import { DANCERS, NIGHT_SKY_BOTTOM, NIGHT_SKY_TOP } from "@/components/disco/constants";
import { beatPhase, countBeat, type BeatCounter } from "./bpmAgent";
import type { BpmViewProps } from "./BpmPanel";

const BEATS_PER_DANCER = 4;
// with no beat (silence, no lock) the dancers still take turns, just slower
const NO_BEAT_DANCER_INTERVAL_MS = 8_000;
// the top screen starts half way round the line-up, so the two screens never show the same kid
const SECONDARY_DANCER_OFFSET = Math.floor(DANCERS.length / 2);

/**
 * One peanuts kid at a time from the disco flier, dancing their loop, the next
 * one stepping in every BEATS_PER_DANCER beats.
 */
export default function BpmDancers({ stream, side }: BpmViewProps) {
  const [turn, setTurn] = useState(0);
  const { tempoRef } = stream;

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

  const offset = side === "secondary" ? SECONDARY_DANCER_OFFSET : 0;
  const dancer = DANCERS[(turn + offset) % DANCERS.length];
  return (
    <div
      className="fixed inset-0 flex items-end justify-center pb-[6%]"
      style={{ background: `linear-gradient(${NIGHT_SKY_TOP}, ${NIGHT_SKY_BOTTOM})` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- an animated webp, next/image would freeze it */}
      <img key={dancer.name} src={dancer.animSrc} alt={dancer.name} className="h-[85%] w-auto object-contain" />
    </div>
  );
}

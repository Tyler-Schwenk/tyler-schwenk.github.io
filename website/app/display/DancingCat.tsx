"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { BpmTempo } from "./bpmAgent";
import { useCanvasLoop } from "./useCanvasLoop";

// a 4 nod loop from the cat video as a sprite sheet (see "Dancers" in DISPLAY.md)
const CAT_SPRITE_SRC = "/video/disco/clips/cat-head.webp";
const SPRITE_COLUMNS = 9;
const SPRITE_FRAME_WIDTH_PX = 640;
const SPRITE_FRAME_HEIGHT_PX = 464;
// the frame of each nod's lowest point, then the loop's end (= the first nod again)
const NOD_FRAMES = [0, 12, 25, 39, 54];
const NODS_PER_LOOP = NOD_FRAMES.length - 1;
// with no beat the cat nods at the video's own pace
const NATIVE_BEAT_MS = 450;

/** the sprite frame for a moment, so each nod bottoms out on a beat */
function catFrame(beats: number): number {
  const beat = Math.floor(beats);
  const nod = ((beat % NODS_PER_LOOP) + NODS_PER_LOOP) % NODS_PER_LOOP;
  const from = NOD_FRAMES[nod];
  return Math.floor(from + (beats - beat) * (NOD_FRAMES[nod + 1] - from));
}

/** beats since the tempo's anchor beat, or a steady count at the native pace with no beat */
function beatsNow(tempo: BpmTempo | null, nowMs: number): number {
  if (!tempo || tempo.beat_ms === null || tempo.period_ms === null) return nowMs / NATIVE_BEAT_MS;
  return (nowMs - tempo.beat_ms) / tempo.period_ms;
}

/** The cat from the cat video, its head nodding on the beat. */
export default function DancingCat({ tempoRef }: { tempoRef: RefObject<BpmTempo | null> }) {
  const spriteRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const sprite = new Image();
    sprite.src = CAT_SPRITE_SRC;
    spriteRef.current = sprite;
  }, []);

  const canvasRef = useCanvasLoop((ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    const sprite = spriteRef.current;
    if (!sprite?.complete) return;
    const frame = catFrame(beatsNow(tempoRef.current, Date.now()));
    const scale = Math.min(width / SPRITE_FRAME_WIDTH_PX, height / SPRITE_FRAME_HEIGHT_PX);
    const drawWidth = SPRITE_FRAME_WIDTH_PX * scale;
    const drawHeight = SPRITE_FRAME_HEIGHT_PX * scale;
    ctx.drawImage(
      sprite,
      (frame % SPRITE_COLUMNS) * SPRITE_FRAME_WIDTH_PX,
      Math.floor(frame / SPRITE_COLUMNS) * SPRITE_FRAME_HEIGHT_PX,
      SPRITE_FRAME_WIDTH_PX,
      SPRITE_FRAME_HEIGHT_PX,
      (width - drawWidth) / 2,
      (height - drawHeight) / 2,
      drawWidth,
      drawHeight
    );
  });

  return <canvas ref={canvasRef} className="absolute inset-0" />;
}

"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { seededRange, seededUnit } from "@/lib/seededRandom";
import styles from "./gallery.module.css";

const STAR_COUNT = 130;

const FLOOR_CELL_PX = 64;
const FLOOR_PERSPECTIVE_PX = 900;
const FLOOR_TILT_DEG = 65;

const FLOOR_STYLE = {
  "--cell": `${FLOOR_CELL_PX}px`,
  "--perspective": `${FLOOR_PERSPECTIVE_PX}px`,
  "--tilt": `${FLOOR_TILT_DEG}deg`,
} as CSSProperties;

/**
 * how far the tilted floor slides per scrolled px so its nearest edge, at the bottom of the screen,
 * moves exactly as fast as the photos. everything further back is slower, so it never outruns them.
 */
function floorSpeed(floorHeightPx: number): number {
  const tiltRad = (FLOOR_TILT_DEG * Math.PI) / 180;
  const depthPx = FLOOR_PERSPECTIVE_PX * Math.cos(tiltRad);
  return (depthPx * FLOOR_PERSPECTIVE_PX) / (depthPx + floorHeightPx * Math.sin(tiltRad)) ** 2;
}

const STARS = Array.from({ length: STAR_COUNT }, (_, i) => ({
  x: `${seededRange(`star-${i}`, "x", 0, 100)}%`,
  y: `${seededRange(`star-${i}`, "y", 0, 100)}%`,
  // squared so most stars are tiny and a few are big
  radiusPx: Number((0.6 + seededUnit(`star-${i}`, "size") ** 2 * 1.9).toFixed(2)),
}));

/** worn tape: wobbly edges, a bit of blur, and red and blue bleeding apart. */
function TapeFilter() {
  return (
    <filter id="gallery-tape" x="-5%" y="-10%" width="110%" height="120%" colorInterpolationFilters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.004 0.2" numOctaves="2" seed="4" />
      {/* green pinned to the middle, so lines only shift sideways */}
      <feColorMatrix values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 1" result="wobble" />
      <feDisplacementMap in="SourceGraphic" in2="wobble" scale="3" xChannelSelector="R" yChannelSelector="G" />
      <feGaussianBlur stdDeviation="0.8 0.5" result="soft" />
      <feColorMatrix in="soft" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
      <feOffset dx="-1" result="red" />
      <feColorMatrix in="soft" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
      <feColorMatrix in="soft" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" />
      <feOffset dx="1.3" result="blue" />
      <feBlend in="red" in2="green" mode="screen" />
      <feBlend in2="blue" mode="screen" />
    </filter>
  );
}

/**
 * starry sky over a laser grid floor, fixed behind the page, with tape texture on everything but the
 * photos. the floor slides with the scroll through a css scroll timeline: a js scroll handler runs
 * a frame behind the photos, which looks like jitter.
 */
export default function LaserBackdrop() {
  const floorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = document.documentElement;
    const setCells = () => {
      const floor = floorRef.current;
      if (!floor) return;
      const travelPx = (page.scrollHeight - page.clientHeight) * floorSpeed(floor.clientHeight);
      floor.style.setProperty("--cells", String(travelPx / FLOOR_CELL_PX));
    };
    // the page's height changes when an album opens or the window resizes
    const observer = new ResizeObserver(setCells);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className={styles.backdrop} aria-hidden="true">
        <svg className={styles.stars}>
          <TapeFilter />
          {STARS.map(({ x, y, radiusPx }, i) => (
            <circle key={i} cx={x} cy={y} r={radiusPx} />
          ))}
        </svg>
        <div ref={floorRef} className={styles.floor} style={FLOOR_STYLE}>
          <div className={styles.floorPlane}>
            <div className={styles.floorGrid} />
          </div>
        </div>
        <div className={styles.grain} />
      </div>
      <div className={styles.screen} aria-hidden="true" />
    </>
  );
}

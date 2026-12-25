"use client";

import { useEffect, useRef } from "react";
import { seededRange, seededUnit } from "@/lib/seededRandom";
import styles from "./gallery.module.css";

const STAR_COUNT = 260;
// has to match --cell in the css. the grid only ever shifts within one cell, so it never runs out
const FLOOR_CELL_PX = 64;
// floor px per scrolled px. at this speed the floor about halfway down the screen keeps pace with the photos
const FLOOR_SPEED = 0.55;
// far away, so they barely move
const STAR_SPEED = 0.06;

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
 * starry sky over a laser grid floor, fixed behind the page, with the tape texture over the top.
 * the floor and stars move only as you scroll, so the photos feel like they're in there.
 */
export default function LaserBackdrop() {
  const starsRef = useRef<SVGSVGElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const follow = () => {
      const scrollPx = window.scrollY;
      if (starsRef.current) starsRef.current.style.transform = `translateY(${-scrollPx * STAR_SPEED}px)`;
      if (gridRef.current) gridRef.current.style.transform = `translateY(${-((scrollPx * FLOOR_SPEED) % FLOOR_CELL_PX)}px)`;
    };
    follow();
    window.addEventListener("scroll", follow, { passive: true });
    return () => window.removeEventListener("scroll", follow);
  }, []);

  return (
    <>
      <div className={styles.backdrop} aria-hidden="true">
        <svg ref={starsRef} className={styles.stars}>
          <TapeFilter />
          {STARS.map(({ x, y, radiusPx }, i) => (
            <circle key={i} cx={x} cy={y} r={radiusPx} />
          ))}
        </svg>
        <div className={styles.floor}>
          <div className={styles.floorPlane}>
            <div ref={gridRef} className={styles.floorGrid} />
          </div>
        </div>
        <div className={styles.grain} />
      </div>
      <div className={styles.screen} aria-hidden="true" />
    </>
  );
}

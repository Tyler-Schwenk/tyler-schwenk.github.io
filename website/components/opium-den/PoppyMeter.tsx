import type { CSSProperties } from "react";
import styles from "./hifi.module.css";

// where the petals, the stem and the wires all meet
const BASE_X = 500;
const BASE_Y = 300;
const RIM_STEPS = 48;
// how much shorter a petal is at its sides than its middle
const SIDE_DROP = 0.42;
const RIPPLE_DEPTH = 0.026;
const VEIN_COUNT = 9;
const VEIN_SPREAD = 0.74;
// how far up its petal each vein gets, uneven like the real thing
const VEIN_REACHES = [0.7, 0.86, 0.62, 0.9, 0.74, 0.88, 0.66, 0.84, 0.72];
// the level's range in hifi.module.css, so the last veins only light on the peaks
const LEVEL_MAX = 20;
const WIRE_COUNT = 9;
const WIRE_GAP = 7;
// room for the stem between the two innermost wires
const WIRE_INSET = 13;
// far enough that the wires run off any screen (the layout clips them)
const WIRE_REACH = 3000;

/** a petal: degrees from straight up, half its width in degrees, its length, and how many ripples its rim has. */
type Petal = { deg: number; halfDeg: number; length: number; ripples: number };

// back to front, a little uneven so it looks drawn
const PETALS: Petal[] = [
  { deg: -64, halfDeg: 34, length: 252, ripples: 3 },
  { deg: 74, halfDeg: 31, length: 262, ripples: 3 },
  { deg: 42, halfDeg: 34, length: 268, ripples: 3 },
  { deg: -34, halfDeg: 33, length: 276, ripples: 3 },
  { deg: 6, halfDeg: 35, length: 290, ripples: 4 },
];

/** a point on the flower as "x y": an angle from straight up, and how far out from its base. */
function polar(deg: number, radius: number): string {
  const rad = (deg * Math.PI) / 180;
  // rounded, so the server and browser agree on the last digits
  return `${(BASE_X + radius * Math.sin(rad)).toFixed(1)} ${(BASE_Y - radius * Math.cos(rad)).toFixed(1)}`;
}

/** how far out a petal's rim is, at from -1 (its left side) to 1 (its right). */
function rimRadius({ length, ripples }: Petal, at: number): number {
  return length * (1 - SIDE_DROP * Math.abs(at) ** 2.6) * (1 + RIPPLE_DEPTH * Math.cos(ripples * Math.PI * at));
}

function petalPath(petal: Petal): string {
  const { deg, halfDeg, length } = petal;
  const rim = Array.from({ length: RIM_STEPS + 1 }, (_, i) => {
    const at = (2 * i) / RIM_STEPS - 1;
    return polar(deg + halfDeg * at, rimRadius(petal, at));
  });
  const base = `${BASE_X} ${BASE_Y}`;
  return `M${base}Q${polar(deg - halfDeg * 1.04, length * 0.3)} ${rim[0]}L${rim.slice(1).join("L")}Q${polar(deg + halfDeg * 1.04, length * 0.3)} ${base}Z`;
}

/** one petal's veins, fanning out from the base. each lights once the level reaches it, the flower's middle first. */
function veins(petal: Petal): { path: string; litAt: number }[] {
  return Array.from({ length: VEIN_COUNT }, (_, i) => {
    const at = ((2 * i) / (VEIN_COUNT - 1) - 1) * VEIN_SPREAD;
    const deg = petal.deg + petal.halfDeg * at;
    const reach = rimRadius(petal, at) * VEIN_REACHES[i];
    const bend = polar(petal.deg + petal.halfDeg * at * 0.7, reach * 0.55);
    return { path: `M${polar(deg, 34)}Q${bend} ${polar(deg, reach)}`, litAt: (Math.abs(deg) / 95) * LEVEL_MAX };
  });
}

/** one wire down from the flower, then out to the side. the outer ones turn first, so none cross. */
function wirePath(index: number, side: 1 | -1): string {
  const x = BASE_X + side * (WIRE_INSET + index * WIRE_GAP);
  return `M${x} ${BASE_Y}V${362 - index * 4}L${x + side * 150} ${458 - index * 10}H${BASE_X + side * WIRE_REACH}`;
}

/**
 * the logo's drawing: a poppy whose veins light up from the middle like a level meter, with
 * wires running down its stem and off both sides of the screen. for show: it swings
 * while something plays, it isn't measuring the sound.
 */
export default function PoppyMeter({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="60 0 880 470" className={styles.meter} data-playing={playing} aria-hidden="true">
      <g className={styles.wiring}>
        {Array.from({ length: WIRE_COUNT }, (_, i) => (
          <path key={i} d={`${wirePath(i, -1)}${wirePath(i, 1)}`} />
        ))}
      </g>
      <path className={styles.stem} d={`M${BASE_X} ${BASE_Y}C512 350 508 405 482 456`} />
      {PETALS.map((petal) => (
        <g key={petal.deg}>
          <path className={styles.petal} d={petalPath(petal)} />
          <g className={styles.veins}>
            {veins(petal).map(({ path, litAt }) => (
              <path key={path} d={path} style={{ "--at": litAt.toFixed(1) } as CSSProperties} />
            ))}
          </g>
        </g>
      ))}
    </svg>
  );
}

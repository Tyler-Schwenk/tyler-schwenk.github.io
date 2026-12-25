import { seededRange, seededUnit } from "@/lib/seededRandom";
import styles from "./gallery.module.css";

const STAR_COUNT = 150;
const TWINKLE_EVERY = 6;

const STARS = Array.from({ length: STAR_COUNT }, (_, i) => ({
  x: `${seededRange(`star-${i}`, "x", 0, 100)}%`,
  y: `${seededRange(`star-${i}`, "y", 0, 100)}%`,
  // squared so most stars are tiny and a few are big
  radiusPx: Number((0.5 + seededUnit(`star-${i}`, "size") ** 2 * 1.3).toFixed(2)),
}));

/** starry sky over a laser grid floor that rolls toward you, fixed behind the whole page. */
export default function LaserBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <svg className={styles.stars}>
        {STARS.map(({ x, y, radiusPx }, i) => (
          <circle key={i} cx={x} cy={y} r={radiusPx} className={i % TWINKLE_EVERY === 0 ? styles.twinkle : undefined} />
        ))}
      </svg>
      <div className={styles.floor}>
        <div className={styles.floorPlane}>
          <div className={styles.floorGrid} />
        </div>
      </div>
    </div>
  );
}

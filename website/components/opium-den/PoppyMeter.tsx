import type { CSSProperties } from "react";
import styles from "./hifi.module.css";
import { PETALS, petalPath, POPPY_VIEW_BOX, STEM_PATH, veins, WIRE_COUNT, wirePath } from "./poppyShape";

/**
 * the logo's drawing: a poppy whose veins light up from the middle like a level meter, with
 * wires running down its stem and off both sides of the screen. for show: it swings
 * while something plays, it isn't measuring the sound.
 */
export default function PoppyMeter({ playing }: { playing: boolean }) {
  return (
    <svg viewBox={POPPY_VIEW_BOX} className={styles.meter} data-playing={playing} aria-hidden="true">
      <g className={styles.wiring}>
        {Array.from({ length: WIRE_COUNT }, (_, i) => (
          <path key={i} d={`${wirePath(i, -1)}${wirePath(i, 1)}`} />
        ))}
      </g>
      <path className={styles.stem} d={STEM_PATH} />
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

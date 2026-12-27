import styles from "./hifi.module.css";
import { CELL_HEIGHT, CELL_WIDTH, GLYPHS, layOutSegments, PADDING, SEGMENTS } from "./segments";

/** text on a slanted 14 segment display, unlit segments faintly showing. letters, digits and - : . only. size it by height. */
export default function SegmentText({ text, className = "h-8" }: { text: string; className?: string }) {
  const { cells, widths, starts, width } = layOutSegments(text);

  return (
    <span className="inline-block">
      <span className="sr-only">{text}</span>
      <svg viewBox={`0 0 ${width} ${CELL_HEIGHT + PADDING}`} className={`${styles.segments} ${className}`} aria-hidden="true">
        {cells.map((char, i) => (
          <g key={i} transform={`translate(${starts[i]} ${PADDING}) skewX(-7)`}>
            {char === ":" && <path d="M1 6h.01M1 12h.01" className={styles.segmentDot} />}
            {char === "." && <path d="M1 18h.01" className={styles.segmentDot} />}
            {widths[i] === CELL_WIDTH &&
              Object.entries(SEGMENTS).map(([name, [x1, y1, x2, y2]]) => (
                <line key={name} x1={x1} y1={y1} x2={x2} y2={y2} data-lit={GLYPHS[char]?.includes(name) ?? false} />
              ))}
          </g>
        ))}
      </svg>
    </span>
  );
}

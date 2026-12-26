import styles from "./hifi.module.css";

const CELL_WIDTH = 14;
const CELL_HEIGHT = 20;
// ":" and "." sit in a narrow gap instead of a whole cell
const DOT_WIDTH = 5;
const PADDING = 2;

/** a 14 segment display's segments as line ends, x1 y1 x2 y2, in a 10 by 18 box. */
const SEGMENTS: Record<string, [number, number, number, number]> = {
  a: [1, 0, 9, 0],
  b: [10, 1, 10, 8],
  c: [10, 10, 10, 17],
  d: [1, 18, 9, 18],
  e: [0, 10, 0, 17],
  f: [0, 1, 0, 8],
  g: [1, 9, 4.3, 9],
  G: [5.7, 9, 9, 9],
  h: [1.4, 1.8, 4, 7.4],
  i: [5, 1.4, 5, 7.8],
  j: [8.6, 1.8, 6, 7.4],
  k: [1.4, 16.2, 4, 10.6],
  l: [5, 10.2, 5, 16.6],
  m: [8.6, 16.2, 6, 10.6],
};

const GLYPHS: Record<string, string> = {
  A: "abcefgG", B: "abcdGil", C: "adef", D: "abcdil", E: "adefgG", F: "aefg", G: "acdefG", H: "bcefgG", I: "adil",
  J: "bcde", K: "efgjm", L: "def", M: "bcefhj", N: "bcefhm", O: "abcdef", P: "abefgG", Q: "abcdefm", R: "abefgGm",
  S: "acdfgG", T: "ail", U: "bcdef", V: "efkj", W: "bcefkm", X: "hjkm", Y: "hjl", Z: "adjk",
  0: "abcdef", 1: "bc", 2: "abdegG", 3: "abcdG", 4: "bcfgG", 5: "acdfgG", 6: "acdefgG", 7: "abc", 8: "abcdefgG", 9: "abcdfgG",
  "-": "gG", " ": "",
};

/** text on a slanted 14 segment display, unlit segments faintly showing. letters, digits and - : . only. size it by height. */
export default function SegmentText({ text, className = "h-8" }: { text: string; className?: string }) {
  const cells = [...text.toUpperCase()];
  const widths = cells.map((char) => (char === ":" || char === "." ? DOT_WIDTH : CELL_WIDTH));
  const starts = widths.map((_, i) => PADDING * 2 + widths.slice(0, i).reduce((sum, width) => sum + width, 0));
  const width = widths.reduce((sum, cell) => sum + cell, PADDING * 2);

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

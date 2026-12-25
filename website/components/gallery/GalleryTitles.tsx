import styles from "./gallery.module.css";

const DEPTH_LAYERS = 16;
const BACK_LAYER_SCALE = 0.84;
// where the letters' sides run back to, in the title's viewBox
const VANISHING_POINT = { x: 500, y: 250 };

const depthScales = Array.from(
  { length: DEPTH_LAYERS },
  (_, i) => BACK_LAYER_SCALE + ((1 - BACK_LAYER_SCALE) * i) / DEPTH_LAYERS
);

function TitleText({ text, className }: { text: string; className: string }) {
  return (
    <text x="500" y="150" textAnchor="middle" textLength="900" lengthAdjust="spacingAndGlyphs" className={className}>
      {text}
    </text>
  );
}

/** the glowing blue 3d "feature presentation" title. sized for one word of 6 to 9 letters. */
export function FeatureTitle({ text }: { text: string }) {
  const { x, y } = VANISHING_POINT;
  return (
    <h1 className={styles.featureTitle}>
      <span className="sr-only">{text}</span>
      <svg viewBox="0 0 1000 200" aria-hidden="true">
        <defs>
          <linearGradient id="feature-face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1a5fb4" />
            <stop offset="1" stopColor="#0b1c4c" />
          </linearGradient>
        </defs>
        {depthScales.map((scale, i) => (
          <g key={scale} transform={`translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`}>
            <TitleText text={text} className={i === 0 ? styles.featureBack : styles.featureSide} />
          </g>
        ))}
        <TitleText text={text} className={styles.featureFace} />
      </svg>
    </h1>
  );
}

/** the silver block letters of an 80s movie channel ident, for an open album. */
export function ChromeTitle({ text }: { text: string }) {
  return (
    <h1 className={styles.chromeTitle}>
      <span className={styles.chromeSides}>{text}</span>
      <span className={styles.chromeFace} aria-hidden="true">
        <span>{text}</span>
      </span>
    </h1>
  );
}

/** a neon movie theatre sign over each section. */
export function MarqueeHeading({ text }: { text: string }) {
  return (
    <h2 className={styles.marquee}>
      <span className="sr-only">{text}</span>
      <svg viewBox="0 0 320 124" aria-hidden="true">
        <defs>
          <linearGradient id="marquee-tube" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff8ad8" />
            <stop offset="0.5" stopColor="#d77bff" />
            <stop offset="1" stopColor="#ffa336" />
          </linearGradient>
          <linearGradient id="marquee-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff0b8" />
            <stop offset="1" stopColor="#d08a2c" />
          </linearGradient>
        </defs>
        <path
          className={styles.marqueeFrame}
          d="M16 40H116C120 18 138 6 160 6S200 18 204 40H304Q312 40 312 48V110Q312 118 304 118H16Q8 118 8 110V48Q8 40 16 40Z"
        />
        <path className={styles.marqueeBracket} d="M52 52H28Q20 52 20 60V98Q20 106 28 106H292Q300 106 300 98V60Q300 52 292 52H268" />
        <path className={styles.marqueeStar} d="M160 14L164.7 27.5L179 27.8L167.6 36.5L171.8 50.2L160 42L148.2 50.2L152.4 36.5L141 27.8L155.3 27.5Z" />
        <text x="160" y="94" textAnchor="middle" className={styles.marqueeText}>
          {text}
        </text>
      </svg>
    </h2>
  );
}

"use client";

import styles from "./hifi.module.css";

const CENTER_X = 500;
const CENTER_Y = 545;
const SWEEP_DEG = 52;
const NEEDLE_COUNT = 21;
const DOT_COUNT = 90;
const TRACE_COUNT = 9;
const SCALE_LABELS = ["-40", "-20", "-10", "-7", "-5", "-3", "0", "+3", "+5", "+8"];
const TICKS_PER_LABEL = 5;
// each spectrum column's bounce, uneven so they don't move in lockstep
const LEFT_BANDS: [string, number][] = [["63", 0.9], ["250", 1.3], ["1k", 0.7], ["12k", 1.1]];
const RIGHT_BANDS: [string, number][] = [["L", 1.2], ["R", 0.95]];

/** a point on the meter: an angle from straight up, and how far out from its center. */
function polar(deg: number, radius: number): [string, string] {
  const rad = (deg * Math.PI) / 180;
  // rounded, so the server and browser agree on the last digits
  return [(CENTER_X + radius * Math.sin(rad)).toFixed(1), (CENTER_Y - radius * Math.cos(rad)).toFixed(1)];
}

function spread(index: number, count: number): number {
  return -SWEEP_DEG + (2 * SWEEP_DEG * index) / (count - 1);
}

function RadialLine({ deg, from, to }: { deg: number; from: number; to: number }) {
  const [x1, y1] = polar(deg, from);
  const [x2, y2] = polar(deg, to);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} />;
}

/** the big arc level meter. for show: it swings while something plays, it isn't measuring the sound. */
function ArcMeter({ playing }: { playing: boolean }) {
  const tickCount = (SCALE_LABELS.length - 1) * TICKS_PER_LABEL + 1;
  return (
    <svg viewBox="60 0 880 420" className={styles.meter} data-playing={playing} aria-hidden="true">
      {/* the glass's wiring, just visible */}
      <g className={styles.wiring}>
        {Array.from({ length: TRACE_COUNT }, (_, i) => (
          <path
            key={i}
            d={`M${430 - i * 8} 268V${300 + i * 4}L${330 - i * 14} ${395 - i * 4}H60M${570 + i * 8} 268V${300 + i * 4}L${670 + i * 14} ${395 - i * 4}H940`}
          />
        ))}
      </g>
      <g className={styles.scale}>
        {Array.from({ length: DOT_COUNT }, (_, i) => {
          const [cx, cy] = polar(spread(i, DOT_COUNT), 440);
          return <circle key={i} cx={cx} cy={cy} r="1.7" />;
        })}
        {Array.from({ length: tickCount }, (_, i) => (
          <RadialLine key={i} deg={spread(i, tickCount)} from={449} to={i % TICKS_PER_LABEL === 0 ? 478 : 461} />
        ))}
        {SCALE_LABELS.map((label, i) => {
          const [x, y] = polar(spread(i, SCALE_LABELS.length), 500);
          return (
            <text key={label} x={x} y={y} textAnchor="middle" dominantBaseline="middle">
              {label}
            </text>
          );
        })}
      </g>
      <g className={styles.needles}>
        {Array.from({ length: NEEDLE_COUNT }, (_, i) => (
          <g key={i} style={{ "--at": i } as React.CSSProperties}>
            <RadialLine deg={spread(i, NEEDLE_COUNT)} from={292} to={424} />
          </g>
        ))}
      </g>
      <path className={styles.innerArc} d="M318 374Q500 262 682 374" />
    </svg>
  );
}

function Spectrum({ bands, playing, className = "" }: { bands: [string, number][]; playing: boolean; className?: string }) {
  return (
    <div className={`gap-2.5 ${className}`} data-playing={playing} aria-hidden="true">
      {bands.map(([label, beatS], i) => (
        <span key={label} className="flex w-9 flex-col items-center gap-2">
          <span className={styles.column}>
            <span className={styles.columnLit} style={{ animationDuration: `${beatS}s`, animationDelay: `${-i * beatS}s` }} />
          </span>
          <span className={styles.label}>{label}</span>
        </span>
      ))}
    </div>
  );
}

/** a word on the display that's either lit or faintly there. */
function Indicator({ on, red = false, children }: { on: boolean; red?: boolean; children: string }) {
  return (
    <span className={`${styles.label} ${styles.indicator}`} data-on={on} data-red={red} aria-hidden={!on}>
      {children}
    </span>
  );
}

/** the live section's title, set into an arc level meter with a spectrum either side, and links down to each part of the page. */
export default function DisplayHero({ live, playing }: { live: boolean; playing: boolean }) {
  return (
    <header className="pb-4">
      <div className="relative">
        <div className="absolute left-0 top-2 hidden flex-col gap-3 md:flex">
          <Indicator on={live} red>On air</Indicator>
          <Indicator on={playing}>Play</Indicator>
          <Indicator on>Stereo</Indicator>
        </div>
        <Spectrum bands={LEFT_BANDS} playing={playing} className="absolute bottom-0 left-0 hidden lg:flex" />
        <Spectrum bands={RIGHT_BANDS} playing={playing} className="absolute bottom-0 right-0 hidden lg:flex" />
        <div className="mx-auto max-w-3xl">
          <ArcMeter playing={playing} />
          <h1 className={`${styles.title} -mt-[5.5%] text-center`}>
            Live from
            <br />
            the den
          </h1>
        </div>
      </div>
      <nav aria-label="On this page" className="mx-auto mt-8 flex max-w-xl justify-between">
        {["Live", "DJs", "Sets"].map((part) => (
          <a key={part} href={`#${part.toLowerCase()}`} className={`${styles.label} ${styles.link} px-2 py-3`}>
            {part}
          </a>
        ))}
      </nav>
      <p className="mx-auto mt-3 max-w-2xl text-balance text-center font-den-mono text-den-muted">
        Whenever one of us is on the decks, in the den or wherever we&apos;re playing, it streams here live, with a chat to
        hang out in. Every session gets recorded, so they&apos;re all below to listen back to.
      </p>
    </header>
  );
}

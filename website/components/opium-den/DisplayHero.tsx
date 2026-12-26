"use client";

import styles from "./hifi.module.css";
import PoppyMeter from "./PoppyMeter";

/** a word on the display that's either lit or faintly there. */
function Indicator({ on, red = false, children }: { on: boolean; red?: boolean; children: string }) {
  return (
    <span className={`${styles.label} ${styles.indicator}`} data-on={on} data-red={red} aria-hidden={!on}>
      {children}
    </span>
  );
}

/** the station's name under the poppy, standing in for a logo until there is one. */
export function DenLogo({ playing }: { playing: boolean }) {
  return (
    <div className="mx-auto max-w-3xl">
      <PoppyMeter playing={playing} />
      <h1 className={`${styles.title} mt-2 text-center`}>
        Live from
        <br />
        the den
      </h1>
    </div>
  );
}

/** the front page's header: the logo, with the display's indicators beside it. */
export default function DisplayHero({ live, playing }: { live: boolean; playing: boolean }) {
  return (
    <header className="pb-4">
      <div className="relative">
        <div className="absolute left-0 top-2 hidden flex-col gap-3 md:flex">
          <Indicator on={live} red>On air</Indicator>
          <Indicator on={playing}>Play</Indicator>
          <Indicator on>Stereo</Indicator>
        </div>
        <DenLogo playing={playing} />
      </div>
    </header>
  );
}

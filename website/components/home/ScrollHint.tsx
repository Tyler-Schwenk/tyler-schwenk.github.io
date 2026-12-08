"use client";

import { useEffect, useState } from "react";

// how far down the page counts as "they've found the scroll"
const HIDE_AFTER_SCROLL_PX = 48;

// pixel chevron as [x, y, width, height] rects on a 7x4 grid
const CHEVRON_RECTS: [number, number, number, number][] = [
  [0, 0, 1, 1], [6, 0, 1, 1], [1, 1, 1, 1], [5, 1, 1, 1], [2, 2, 1, 1], [4, 2, 1, 1], [3, 3, 1, 1],
];

/**
 * a small bobbing chevron at the bottom of the phone screen saying there's more
 * world below. fades away once you scroll and comes back at the top.
 */
export default function ScrollHint() {
  const [atTop, setAtTop] = useState(true);

  useEffect(() => {
    const onScroll = () => setAtTop(window.scrollY < HIDE_AFTER_SCROLL_PX);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`world-scroll-hint md:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-[10001] pointer-events-none flex flex-col items-center gap-1 transition-opacity duration-300 ${atTop ? "opacity-80" : "opacity-0"}`}
    >
      <span className="pixel-font text-[7px] text-[#F8D030] drop-shadow-[1px_1px_0_rgba(0,0,0,1)]">SCROLL</span>
      <svg viewBox="0 0 7 4" shapeRendering="crispEdges" className="w-5 h-auto drop-shadow-[1px_1px_0_rgba(0,0,0,1)]">
        {CHEVRON_RECTS.map(([x, y, w, h]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} fill="#F8D030" />
        ))}
      </svg>
    </div>
  );
}

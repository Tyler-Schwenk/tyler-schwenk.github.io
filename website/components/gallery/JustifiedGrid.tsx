"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { justifyRows } from "./justifyRows";

const GAP_PX = 8;
const MOBILE_GAP_PX = 4;
const MOBILE_MAX_WIDTH_PX = 640;

interface JustifiedGridProps {
  /** width / height of each tile, in order */
  aspects: number[];
  rowHeightPx: number;
  mobileRowHeightPx: number;
  renderTile: (index: number) => ReactNode;
}

/** edge-to-edge rows of tiles that keep each photo's shape. */
export default function JustifiedGrid({ aspects, rowHeightPx, mobileRowHeightPx, renderTile }: JustifiedGridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      // 0 means a parent is display:none. keep the old layout so scroll position survives
      if (entry.contentRect.width > 0) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const mobile = width > 0 && width <= MOBILE_MAX_WIDTH_PX;
  const gap = mobile ? MOBILE_GAP_PX : GAP_PX;
  const rowHeight = mobile ? mobileRowHeightPx : rowHeightPx;
  // before the first measure (and in the static html) tiles just wrap at the target height
  const sizes = width
    ? justifyRows(aspects, width, rowHeight, gap)
    : aspects.map((aspect) => ({ width: Math.floor(aspect * rowHeight), height: rowHeight }));

  return (
    // above the gallery's scanlines, which sit at z-1
    <div ref={ref} className="relative z-[2] flex flex-wrap" style={{ gap }}>
      {sizes.map((size, i) => (
        <div key={i} className="relative overflow-hidden bg-[#0b0820]" style={size}>
          {renderTile(i)}
        </div>
      ))}
    </div>
  );
}

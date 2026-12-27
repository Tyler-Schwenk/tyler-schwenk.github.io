import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { CELL_HEIGHT, CELL_WIDTH, GLYPHS, layOutSegments, PADDING, SEGMENTS } from "@/components/opium-den/segments";
import { usePalette } from "~/theme/theme";

const SLANT = Math.tan((-7 * Math.PI) / 180);
const STROKE_WIDTH = 1.5;
const DOT_WIDTH = 2.4;
const UNLIT_OPACITY = 0.07;
const GLOW_WIDTH = 4;
const GLOW_OPACITY = 0.14;
const DOTS: Record<string, number[]> = { ":": [6, 12], ".": [18] };

type Paths = { lit: string; unlit: string; dots: string; width: number };

function segmentPaths(text: string): Paths {
  const { cells, widths, starts, width } = layOutSegments(text);
  const paths: Paths = { lit: "", unlit: "", dots: "", width };
  const at = (cell: number, x: number, y: number) => `${(starts[cell] + x + SLANT * y).toFixed(2)} ${(PADDING + y).toFixed(2)}`;
  cells.forEach((char, cell) => {
    for (const y of DOTS[char] ?? []) paths.dots += `M${at(cell, 1, y)}h.01`;
    if (widths[cell] !== CELL_WIDTH) return;
    for (const [name, [x1, y1, x2, y2]] of Object.entries(SEGMENTS)) {
      const line = `M${at(cell, x1, y1)}L${at(cell, x2, y2)}`;
      if (GLYPHS[char]?.includes(name)) paths.lit += line;
      else paths.unlit += line;
    }
  });
  return paths;
}

/** text on a slanted 14 segment display, unlit segments faintly showing. letters, digits and - : . only. */
export function SegmentText({ text, height, label }: { text: string; height: number; label?: string }) {
  const { ink } = usePalette();
  const { lit, unlit, dots, width } = useMemo(() => segmentPaths(text), [text]);
  const boxHeight = CELL_HEIGHT + PADDING;
  const line = { fill: "none", stroke: ink, strokeLinecap: "round" } as const;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label ?? text}>
      <Svg width={(height * width) / boxHeight} height={height} viewBox={`0 0 ${width} ${boxHeight}`}>
        <Path {...line} d={unlit} strokeWidth={STROKE_WIDTH} opacity={UNLIT_OPACITY} />
        <Path {...line} d={lit} strokeWidth={GLOW_WIDTH} opacity={GLOW_OPACITY} />
        <Path {...line} d={lit} strokeWidth={STROKE_WIDTH} />
        <Path {...line} d={dots} strokeWidth={DOT_WIDTH} />
      </Svg>
    </View>
  );
}

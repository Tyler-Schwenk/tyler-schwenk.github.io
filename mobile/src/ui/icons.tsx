import Svg, { Path } from "react-native-svg";
import { usePalette } from "~/theme/theme";

/** 24 by 24 paths. filled ones are solid, the rest are drawn as lines. */
const ICONS = {
  play: { d: "M7 4v16l13-8Z", filled: true },
  pause: { d: "M6 4h4v16H6ZM14 4h4v16h-4Z", filled: true },
  stop: { d: "M6 6h12v12H6Z", filled: true },
  home: { d: "M3 11 12 3l9 8M6 9v11h12V9", filled: false },
  live: { d: "M12 12h.01M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14", filled: false },
  archive: { d: "M3 12h2M7 7v10M11 4v16M15 8v8M19 6v12M22 12h0", filled: false },
  artists: { d: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M12 3v2M12 19v2", filled: false },
  you: { d: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21c1-5 4-7 8-7s7 2 8 7", filled: false },
  back: { d: "M15 4 7 12l8 8", filled: false },
  forward: { d: "m9 4 8 8-8 8", filled: false },
  down: { d: "m4 9 8 8 8-8", filled: false },
  close: { d: "M5 5l14 14M19 5 5 19", filled: false },
  bell: { d: "M6 17V11a6 6 0 0 1 12 0v6l2 2H4ZM10 21h4", filled: false },
  bellOn: { d: "M6 17V11a6 6 0 0 1 12 0v6l2 2H4ZM10 21h4v1h-4Z", filled: true },
  send: { d: "M4 12h15M12 5l7 7-7 7", filled: false },
  share: { d: "M12 15V3M7 8l5-5 5 5M5 12v8h14v-8", filled: false },
  more: { d: "M5 12h.01M12 12h.01M19 12h.01", filled: false },
  check: { d: "m4 13 5 5L20 6", filled: false },
  plus: { d: "M12 4v16M4 12h16", filled: false },
  moon: { d: "M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10Z", filled: false },
  copy: { d: "M8 8h12v12H8ZM16 8V4H4v12h4", filled: false },
  camera: { d: "M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0", filled: false },
} as const;

export type IconName = keyof typeof ICONS;

/** an icon on its own means nothing to a screen reader, so whatever it's in has to be labelled. */
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const palette = usePalette();
  const { d, filled } = ICONS[name];
  const ink = color ?? palette.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path d={d} fill={filled ? ink : "none"} stroke={filled ? "none" : ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

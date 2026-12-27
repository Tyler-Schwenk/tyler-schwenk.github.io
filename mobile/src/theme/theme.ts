import { createContext, use } from "react";

/** the site's hi-fi display colours (website/app/globals.css, .den-hifi). */
export type Palette = {
  bg: string;
  raised: string;
  ink: string;
  muted: string;
  faint: string;
  line: string;
  accent: string;
  accentSoft: string;
};

export const GREEN: Palette = {
  bg: "#030605",
  raised: "#04100b",
  ink: "#86ffce",
  muted: "#56bd8c",
  faint: "#3f8f6a",
  line: "rgba(116, 255, 187, 0.17)",
  accent: "#ff5a3a",
  accentSoft: "#ff8a68",
};

/** recordings are lit amber, so they never look live. */
export const AMBER: Palette = {
  bg: "#030605",
  raised: "#0c0802",
  ink: "#ffca5f",
  muted: "#cf9f4b",
  faint: "#a37a35",
  line: "rgba(255, 202, 95, 0.18)",
  accent: "#ff4a30",
  accentSoft: "#ff7a5c",
};

export const POPPY_LINE = "#dcfff3";
export const POPPY_GLOW = "#35e0ac";

export const FONT = { wide: "Michroma_400Regular", mono: "VT323_400Regular" } as const;

export const GAP = { xs: 4, sm: 8, md: 16, lg: 24, xl: 36 } as const;
// apple's 44 pt and android's 48 dp, whichever's bigger
export const TOUCH_TARGET = 48;
export const PAGE_MAX_WIDTH = 720;

export const PaletteContext = createContext<Palette>(GREEN);

export function usePalette(): Palette {
  return use(PaletteContext);
}

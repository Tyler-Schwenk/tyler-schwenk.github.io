/** a 14 segment display's letters and layout, shared by the site and the phone app. */

export const CELL_WIDTH = 14;
export const CELL_HEIGHT = 20;
// ":" and "." sit in a narrow gap instead of a whole cell
const DOT_WIDTH = 5;
export const PADDING = 2;

/** a 14 segment display's segments as line ends, x1 y1 x2 y2, in a 10 by 18 box. */
export const SEGMENTS: Record<string, [number, number, number, number]> = {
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

export const GLYPHS: Record<string, string> = {
  A: "abcefgG", B: "abcdGil", C: "adef", D: "abcdil", E: "adefgG", F: "aefg", G: "acdefG", H: "bcefgG", I: "adil",
  J: "bcde", K: "efgjm", L: "def", M: "bcefhj", N: "bcefhm", O: "abcdef", P: "abefgG", Q: "abcdefm", R: "abefgGm",
  S: "acdfgG", T: "ail", U: "bcdef", V: "efkj", W: "bcefkm", X: "hjkm", Y: "hjl", Z: "adjk",
  0: "abcdef", 1: "bc", 2: "abdegG", 3: "abcdG", 4: "bcfgG", 5: "acdfgG", 6: "acdefgG", 7: "abc", 8: "abcdefgG", 9: "abcdfgG",
  "-": "gG", " ": "",
};

/** where each character goes, and how wide the whole readout is. */
export function layOutSegments(text: string): { cells: string[]; widths: number[]; starts: number[]; width: number } {
  const cells = [...text.toUpperCase()];
  const widths = cells.map((char) => (char === ":" || char === "." ? DOT_WIDTH : CELL_WIDTH));
  const starts = widths.map((_, i) => PADDING * 2 + widths.slice(0, i).reduce((sum, width) => sum + width, 0));
  return { cells, widths, starts, width: widths.reduce((sum, cell) => sum + cell, PADDING * 2) };
}

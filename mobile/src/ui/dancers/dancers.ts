/**
 * the app's dancers: twelve two-frame figures, like an old lcd game's. the second frame is
 * the first one mirrored. they're numbered like the site's characters, so a pick is the
 * same slot on both, just drawn differently (the backend's DJ_ROOM_CHARACTER_COUNT).
 */

export const DANCER_WIDTH = 48;
export const DANCER_HEIGHT = 64;

/** solid is filled in, line is an outline, and hole is cut out of whatever's under it. */
export type Shape = { kind: "solid" | "line" | "hole"; d: string };

export type Dancer = {
  name: string;
  /** what doesn't move between frames. symmetrical, since the frames mirror around it. */
  body: Shape[];
  /** arms and legs, and anything else that swings. */
  limbs: string;
};

const FLOOR_Y = 62;

function circle(x: number, y: number, r: number): string {
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
}

function eyes(y: number, apart = 4, r = 1.6): Shape {
  return { kind: "hole", d: circle(24 - apart, y, r) + circle(24 + apart, y, r) };
}

type Joints = {
  /** how far the shoulders are from the middle. */
  shoulder: number;
  shoulderY: number;
  hip: number;
  hipY: number;
};

/** one arm pointing at the ceiling, one on the hip, one knee out. */
function disco({ shoulder, shoulderY, hip, hipY }: Joints): string {
  const kneeY = (hipY + FLOOR_Y) / 2;
  return [
    `M${24 - shoulder} ${shoulderY}L${24 - shoulder - 8} ${shoulderY - 13}`,
    `M${24 + shoulder} ${shoulderY}l7 6l-7 6`,
    `M${24 - hip} ${hipY}V${FLOOR_Y}h-4`,
    `M${24 + hip} ${hipY}L${24 + hip + 7} ${kneeY}L${24 + hip + 3} ${FLOOR_Y}h4`,
  ].join("");
}

/** both arms up and swaying the same way. */
function sway({ shoulder, shoulderY, hip, hipY }: Joints): string {
  return [
    `M${24 - shoulder} ${shoulderY}q-8 -4 -9 -14`,
    `M${24 + shoulder} ${shoulderY}q8 -3 4 -15`,
    `M${24 - hip} ${hipY}L${24 - hip - 4} ${FLOOR_Y}h-4`,
    `M${24 + hip} ${hipY}L${24 + hip} ${FLOOR_Y}h4`,
  ].join("");
}

/** elbows at right angles, one up and one down. */
function robot({ shoulder, shoulderY, hip, hipY }: Joints): string {
  return [
    `M${24 - shoulder} ${shoulderY}h-7v-10`,
    `M${24 + shoulder} ${shoulderY}h7v10`,
    `M${24 - hip} ${hipY}V${FLOOR_Y}h-4`,
    `M${24 + hip} ${hipY}v7h5V${FLOOR_Y}h3`,
  ].join("");
}

/** arms out for balance, one leg kicked. */
function kick({ shoulder, shoulderY, hip, hipY }: Joints): string {
  return [
    `M${24 - shoulder} ${shoulderY}l-9 -4`,
    `M${24 + shoulder} ${shoulderY}l8 -9`,
    `M${24 - hip} ${hipY}V${FLOOR_Y}h-4`,
    `M${24 + hip} ${hipY}L${24 + hip + 10} ${FLOOR_Y - 6}l3 -3`,
  ].join("");
}

export const DANCERS: readonly Dancer[] = [
  {
    name: "Poppy",
    body: [
      { kind: "solid", d: [circle(24, 8, 7), circle(15, 14, 7), circle(33, 14, 7), circle(19, 23, 7), circle(29, 23, 7)].join("") },
      { kind: "hole", d: circle(24, 16, 6) },
      { kind: "solid", d: circle(21.5, 15.5, 1.4) + circle(26.5, 15.5, 1.4) },
      { kind: "solid", d: "M21 28h6v18h-6Z" },
    ],
    limbs: sway({ shoulder: 2, shoulderY: 36, hip: 2, hipY: 45 }),
  },
  {
    name: "Tape",
    body: [
      { kind: "solid", d: "M9 9h30a3 3 0 0 1 3 3v22a3 3 0 0 1 -3 3H9a3 3 0 0 1 -3 -3V12a3 3 0 0 1 3 -3Z" },
      { kind: "hole", d: circle(16, 20, 4.5) + circle(32, 20, 4.5) + "M15 37l3 -6h12l3 6Z" },
      { kind: "solid", d: circle(16, 20, 1.8) + circle(32, 20, 1.8) },
    ],
    limbs: disco({ shoulder: 17, shoulderY: 26, hip: 7, hipY: 37 }).replaceAll("l7 6l-7 6", "l5 6l-5 6"),
  },
  {
    name: "Wax",
    body: [
      { kind: "solid", d: circle(24, 21, 16) },
      { kind: "hole", d: circle(24, 21, 6.5) },
      { kind: "solid", d: circle(21.8, 20.5, 1.3) + circle(26.2, 20.5, 1.3) },
    ],
    limbs: kick({ shoulder: 13, shoulderY: 30, hip: 5, hipY: 37 }),
  },
  {
    name: "Moth",
    body: [
      { kind: "solid", d: "M24 22C14 8 2 14 4 25c1 7 9 9 14 7c-5 4 -4 12 1 11q5 -2 5 -10q0 8 5 10c5 1 6 -7 1 -11c5 2 13 0 14 -7c2 -11 -10 -17 -20 -3Z" },
      { kind: "solid", d: circle(24, 15, 6) },
      { kind: "line", d: "M21 10Q18 3 12 4M27 10Q30 3 36 4" },
      eyes(15, 2.5, 1.5),
    ],
    limbs: "M22 42L18 62h-4M26 42L30 52L26 62h4",
  },
  {
    name: "Imp",
    body: [
      { kind: "solid", d: circle(24, 15, 13) },
      { kind: "hole", d: circle(24, 4, 8) },
      { kind: "solid", d: "M19 27h10l5 19H14Z" },
      eyes(17, 5),
      { kind: "hole", d: "M20 22q4 3 8 0l-1 1.5q-3 2 -6 0Z" },
    ],
    limbs: sway({ shoulder: 6, shoulderY: 33, hip: 4, hipY: 46 }),
  },
  {
    name: "Lantern",
    body: [
      { kind: "line", d: "M18 7q6 -7 12 0" },
      { kind: "solid", d: "M15 7h18l3 5v20l-3 5H15l-3 -5V12Z" },
      { kind: "hole", d: "M17 13h14v18H17Z" },
      { kind: "solid", d: "M24 15q7 8 0 14q-7 -6 0 -14Z" },
      { kind: "hole", d: circle(22.4, 24, 0.9) + circle(25.6, 24, 0.9) },
    ],
    limbs: robot({ shoulder: 12, shoulderY: 25, hip: 5, hipY: 37 }),
  },
  {
    name: "Cat",
    body: [
      { kind: "solid", d: "M13 18V5l7 5h8l7 -5v13q0 9 -11 9T13 18Z" },
      { kind: "solid", d: "M19 28h10q5 9 3 18H16q-2 -9 3 -18Z" },
      eyes(17, 5, 1.9),
      { kind: "hole", d: "M22.5 21h3l-1.5 2Z" },
    ],
    limbs: `${disco({ shoulder: 6, shoulderY: 32, hip: 4, hipY: 46 })}M16 44q-9 1 -8 -8`,
  },
  {
    name: "Ghost",
    body: [
      { kind: "solid", d: "M10 24a14 16 0 0 1 28 0v30l-4.7 -5l-4.6 5l-4.7 -5l-4.7 5l-4.6 -5l-4.7 5Z" },
      eyes(22, 5, 2.4),
      { kind: "hole", d: circle(24, 30, 2) },
    ],
    limbs: "M10 32q-7 -3 -6 -12M38 32q8 1 7 9",
  },
  {
    name: "Cactus",
    body: [
      { kind: "solid", d: "M16 18a8 10 0 0 1 16 0v28H16Z" },
      { kind: "hole", d: "M19 30v5h1v-5ZM28 30v5h1v-5ZM23.5 36v5h1v-5Z" },
      { kind: "line", d: "M24 8V4M21 5l3 3l3 -3" },
      eyes(19, 3.5),
    ],
    limbs: "M16 34h-7v-12M32 34h7v7M20 46V62h-4M28 46l5 8l-3 8h4",
  },
  {
    name: "Toadstool",
    body: [
      { kind: "solid", d: "M4 24C4 -1 44 -1 44 24q-20 5 -40 0Z" },
      { kind: "hole", d: circle(24, 11, 3.5) + circle(12, 18, 2.6) + circle(36, 18, 2.6) },
      { kind: "solid", d: "M17 28h14l2 18H15Z" },
      eyes(33, 3.5),
    ],
    limbs: kick({ shoulder: 7, shoulderY: 37, hip: 4, hipY: 46 }),
  },
  {
    name: "Robot",
    body: [
      { kind: "line", d: "M24 7V3" },
      { kind: "solid", d: circle(24, 3, 1.6) },
      { kind: "solid", d: "M14 7h20v14H14ZM21 21h6v3h-6ZM13 24h22v21H13Z" },
      { kind: "hole", d: "M17 11h5v4h-5ZM26 11h5v4h-5ZM19 17.5h10v1.2H19ZM18 29h12v7H18Z" },
      { kind: "line", d: "M20 34l2 -3l2 3l2 -3l2 3" },
    ],
    limbs: robot({ shoulder: 11, shoulderY: 29, hip: 5, hipY: 45 }),
  },
  {
    name: "Saturn",
    body: [
      { kind: "solid", d: circle(24, 19, 11) },
      { kind: "line", d: "M14 23C2 27 3 30 24 26C45 22 46 13 34 14" },
      eyes(17, 4),
      { kind: "solid", d: "M20 31h8l3 14H17Z" },
    ],
    limbs: disco({ shoulder: 5, shoulderY: 35, hip: 4, hipY: 45 }),
  },
];

/** the dancer for a number from the backend. past the list (a crowded room) it starts over. */
export function dancerFor(avatar: number): Dancer {
  return DANCERS[avatar % DANCERS.length];
}

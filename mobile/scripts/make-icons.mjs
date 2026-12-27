/**
 * draws the app's icons and splash from the poppy into assets/. run it again if the poppy
 * changes: node scripts/make-icons.mjs (from mobile/, with website/ installed for sharp)
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PETALS, petalPath, STEM_PATH, veins } from "../../website/components/opium-den/poppyShape.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(path.join(here, "../../website/package.json"))("sharp");

const SIZE_PX = 1024;
const BACKGROUND = "#030605";
const LINE = "#dcfff3";
const GLOW = "#35e0ac";
// the flower's middle and size in its own drawing
const FLOWER_MIDDLE = { x: 500, y: 235 };
const FLOWER_SPAN = 640;

/** the poppy filling `share` of a square picture. */
function poppySvg({ share, line, petalFill, glow, background }) {
  const scale = (SIZE_PX * share) / FLOWER_SPAN;
  const glowFilter = glow ? `filter="url(#glow)"` : "";
  const petals = PETALS.map(
    (petal) => `<path d="${petalPath(petal)}" fill="${petalFill}" stroke="${line}" stroke-width="9" stroke-linejoin="round" ${glowFilter}/>
      <g fill="none" stroke="${line}" stroke-width="4.5" stroke-linecap="round">${veins(petal).map(({ path: d }) => `<path d="${d}"/>`).join("")}</g>`
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE_PX}" height="${SIZE_PX}">
    <defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0" stdDeviation="9" flood-color="${GLOW}"/></filter></defs>
    ${background ? `<rect width="100%" height="100%" fill="${background}"/>` : ""}
    <g transform="translate(${SIZE_PX / 2} ${SIZE_PX / 2}) scale(${scale}) translate(${-FLOWER_MIDDLE.x} ${-FLOWER_MIDDLE.y})">
      <path d="${STEM_PATH}" fill="none" stroke="${line}" stroke-width="14" stroke-linecap="round" ${glowFilter}/>
      ${petals}
    </g></svg>`;
}

const PICTURES = {
  "icon.png": { share: 0.82, line: LINE, petalFill: BACKGROUND, glow: true, background: BACKGROUND },
  // android crops the foreground to its middle two thirds
  "icon-foreground.png": { share: 0.54, line: LINE, petalFill: BACKGROUND, glow: true },
  "icon-monochrome.png": { share: 0.54, line: "#ffffff", petalFill: "none", glow: false },
  "splash.png": { share: 0.9, line: LINE, petalFill: BACKGROUND, glow: true },
};

for (const [name, look] of Object.entries(PICTURES)) {
  let picture = sharp(Buffer.from(poppySvg(look))).png();
  // the app store turns away icons with transparency
  if (look.background) picture = picture.flatten({ background: look.background });
  await picture.toFile(path.join(here, "../assets", name));
}
